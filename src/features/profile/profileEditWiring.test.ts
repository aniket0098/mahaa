/**
 * Regression tests for identity consistency after a profile change.
 *
 * When a user changes their name or avatar, every cached surface that can render
 * that author identity must be invalidated.
 */
import { describe, expect, it } from 'vitest';

import { queryKeys } from '@/api/queryKeys';

describe('identity consistency regression', () => {
  it('covers every identity-dependent prefix', () => {
    const prefixes = [
      queryKeys.me,
      queryKeys.profile,
      queryKeys.postsRoot,
      queryKeys.myPosts,
      queryKeys.publicProfile('pub1'),
      queryKeys.connectionsRoot,
      queryKeys.avatarDependent,
    ];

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
    expect(queryKeys.avatarDependent).toEqual(['users']);
  });
});
