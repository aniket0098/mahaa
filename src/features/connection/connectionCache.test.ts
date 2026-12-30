/**
 * The shared connection-cache invalidation — which query families a connection
 * change refreshes, and *which spellings* of them.
 *
 * The behaviour pinned here is the one Stage 38B's §10 requires: a relationship
 * change must not leave the inbox, the badge or the conversation list lying about
 * the state it just changed. It also pins that the messaging key is the realtime
 * bridge's own object, so this helper and the socket can never target two
 * different caches (the failure being an invalidation that "succeeds" and
 * refreshes nothing).
 *
 * `react-native`, `tokenStorage` and `env` are mocked for the same reason
 * `client.test.ts` mocks them: `connectionCache` reaches the realtime bridge,
 * which reads them at import time and cannot load in Node.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove: () => {} }) },
}));

vi.mock('@/auth/tokenStorage', () => ({
  tokenStorage: {
    get: async () => null,
    set: async () => undefined,
    clear: async () => undefined,
  },
}));

vi.mock('@/lib/env', () => ({
  env: {
    apiBaseUrl: 'http://api.test/api/v1',
    needsDeviceConfiguration: false,
  },
}));

// The `vi.mock` calls above must precede these imports.
/* eslint-disable import/first -- vi.mock must precede the imports it replaces. */
import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/api/queryKeys';
import { invalidateConnections } from '@/features/connection/connectionCache';
import { messagingQueryKeys, notificationQueryKeys } from '@/realtime/queryBridge';
/* eslint-enable import/first */

/** A stand-in that records the query keys it was asked to invalidate, by reference. */
function recorder() {
  const keys: (readonly unknown[])[] = [];
  const client = {
    invalidateQueries: (filter: { queryKey: readonly unknown[] }) => {
      keys.push(filter.queryKey);
      return Promise.resolve();
    },
  };
  return { keys, client: client as unknown as QueryClient };
}

describe('invalidateConnections', () => {
  it('refreshes the whole connections family by default', () => {
    const { keys, client } = recorder();
    invalidateConnections(client);
    // The bare prefix, so every `connections(...)` variant and every surface that
    // derives from it (search rows, profile state, the three lists) refreshes.
    expect(keys).toHaveLength(1);
    expect(keys[0]).toBe(queryKeys.connectionsRoot);
  });

  it('refreshes the inbox and its count when a notification was settled', () => {
    const { keys, client } = recorder();
    invalidateConnections(client, { notifications: true });
    expect(keys).toHaveLength(3);
    expect(keys[0]).toBe(queryKeys.connectionsRoot);
    expect(keys).toContain(notificationQueryKeys.list);
    expect(keys).toContain(notificationQueryKeys.unreadCount);
  });

  it('refreshes the conversation list when messageability changed', () => {
    const { keys, client } = recorder();
    invalidateConnections(client, { messaging: true });
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(queryKeys.connectionsRoot);
    // Identity, not equality: it must be the bridge's own key object, or the
    // socket and this helper would target two different caches.
    expect(keys[1]).toBe(messagingQueryKeys.conversations);
  });

  it('covers all four families for an accept, and nothing else', () => {
    const { keys, client } = recorder();
    invalidateConnections(client, { notifications: true, messaging: true });
    expect(keys).toHaveLength(4);
    expect(new Set(keys).size).toBe(4);
    expect(keys).toContain(queryKeys.connectionsRoot);
    expect(keys).toContain(notificationQueryKeys.list);
    expect(keys).toContain(notificationQueryKeys.unreadCount);
    expect(keys).toContain(messagingQueryKeys.conversations);
  });
});
