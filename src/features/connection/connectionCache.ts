/**
 * One place that decides which query families a connection change refreshes.
 *
 * A connection transition is not local to the connections list. Accepting a
 * request also *resolves a notification* (the `connection_request` the caller
 * was shown), moves the badge count, and can make somebody messageable — so a
 * screen that invalidated only `['connections']` would leave the bell, the inbox
 * and the conversation list lying about the state it just changed. That is the
 * exact inconsistency §10 of the Stage 38B brief forbids ("Home search shows
 * Connect, Connections shows Connected"), and the reason this lives in one
 * function instead of four hooks each remembering their own key list.
 *
 * The scope is explicit rather than "invalidate everything":
 *
 *  - **`send` / `cancel`** change only the caller's own relationship rows. The
 *    notification a send produces belongs to the *other* person, so the caller's
 *    inbox does not move. Default scope — connections only.
 *  - **`accept` / `decline`** settle a request the caller was *notified* about,
 *    so the inbox and its count are stale too.
 *  - **`accept`** additionally makes the pair messageable, so the conversation
 *    list is stale.
 *  - **`remove`** deletes an accepted connection, which revokes messageability.
 *
 * The conversation key is the bridge's own (`messagingQueryKeys.conversations`),
 * not a second copy: a duplicate spelling of that key would split the cache and
 * silently stop the realtime bridge from refreshing the inbox.
 */

import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/api/queryKeys';
import { messagingQueryKeys, notificationQueryKeys } from '@/realtime/queryBridge';

export interface ConnectionCacheScope {
  /** The caller's own notification rows and unread count also changed. */
  notifications?: boolean;
  /** The pair's ability to hold a conversation also changed. */
  messaging?: boolean;
}

/**
 * Invalidate every cache family a connection change can touch.
 *
 * `connectionsRoot` is the bare `['connections']` prefix, so one call covers
 * `connections()`, `connections('accepted')`, the search suggestions, the public
 * profile's relationship state and the Connections screen's three lists — every
 * surface derives from the same rows, which is what keeps them in agreement.
 *
 * Invalidation is deliberately used rather than a hand-written cache patch: the
 * server already returns the canonical row from every verb, and REST stays the
 * only authority on what a relationship *is*.
 */
export function invalidateConnections(
  queryClient: QueryClient,
  scope: ConnectionCacheScope = {},
): void {
  void queryClient.invalidateQueries({ queryKey: queryKeys.connectionsRoot });

  if (scope.notifications) {
    void queryClient.invalidateQueries({ queryKey: notificationQueryKeys.list });
    void queryClient.invalidateQueries({ queryKey: notificationQueryKeys.unreadCount });
  }

  if (scope.messaging) {
    void queryClient.invalidateQueries({ queryKey: messagingQueryKeys.conversations });
  }
}
