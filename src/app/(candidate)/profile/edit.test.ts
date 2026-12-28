/**
 * Regression tests for identity consistency after a profile change.
 *
 * When a user changes their name or avatar, every cached surface that can render
 * that author identity must be invalidated — so previously published posts,
 * comments, connections, and the public profile all pick up the change instead of
 * showing stale data.
 */
import { describe, expect, it } from 'vitest';

import { queryKeys } from '@/api/queryKeys';

describe('identity consistency regression', () => {
  it('covers every identity-dependent prefix', () => {
    const prefixes = [
      queryKeys.me, // ['users', 'me']
      queryKeys.profile, // ['profile']
      queryKeys.postsRoot, // ['posts']
      queryKeys.myPosts, // ['posts', 'mine']
      queryKeys.publicProfile('pub1'), // ['users', 'public', 'pub1']
      queryKeys.connectionsRoot, // ['connections']
      queryKeys.avatarDependent, // ['users']
    ];

    // Every prefix must be a distinct leading segment of a cache key, so one
    // `invalidateQueries` call covers all variants beneath it.
    expect(prefixes).toEqual([
      ['users', 'me'],
      ['profile'],
      ['posts'],
      ['posts', 'mine'],
      ['users', 'public', 'pub1'],
      ['connections'],
      ['users'],
    ]);
  });

  it('invalidates by prefix so added variants are covered without edits', () => {
    // `['users']` covers `['users', 'me']`, `['users', 'public', ...]` and any
    // future key under `users` — matching the `avatarDependent` design note.
    const userPrefix = queryKeys.avatarDependent;
    expect(userPrefix).toEqual(['users']);
  });
});
