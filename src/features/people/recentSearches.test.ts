/**
 * The pure rules behind the recent-search list.
 *
 * These are the behaviours a suggestion panel depends on and that a naive
 * implementation gets wrong: a keystroke must not become history, the same search
 * must not be stored twice, the newest spelling must win, the list must stay
 * bounded, and a corrupt stored payload must degrade to a clean list rather than
 * a row nobody can tap.
 */

import { describe, expect, it } from 'vitest';

import {
  MAX_RECENT_SEARCHES,
  MIN_RECENT_SEARCH_LENGTH,
  addRecentSearch,
  isRecordableSearch,
  normalizeSearchTerm,
  removeRecentSearch,
  sanitizeRecentSearches,
} from '@/features/people/recentSearches';

describe('normalisation', () => {
  it('trims the ends and collapses runs of whitespace', () => {
    expect(normalizeSearchTerm('  aniket   sharma ')).toBe('aniket sharma');
    expect(normalizeSearchTerm('a\t b')).toBe('a b');
  });

  it('treats a term as recordable only at or above the minimum length', () => {
    expect(isRecordableSearch('a')).toBe(false);
    expect(isRecordableSearch('  a  ')).toBe(false);
    expect(isRecordableSearch('ab')).toBe(true);
    expect(isRecordableSearch('  ab ')).toBe(true);
    expect(MIN_RECENT_SEARCH_LENGTH).toBe(2);
  });
});

describe('addRecentSearch', () => {
  it('records a new term at the front (most recent first)', () => {
    expect(addRecentSearch(['priya'], 'aniket')).toEqual(['aniket', 'priya']);
  });

  it('refuses to record a term too short to search', () => {
    // A half-typed fragment must not become history, and the existing list is
    // returned unchanged rather than dropped.
    expect(addRecentSearch(['priya'], 'a')).toEqual(['priya']);
    expect(addRecentSearch([], ' ')).toEqual([]);
  });

  it('moves an existing term to the front instead of duplicating it', () => {
    expect(addRecentSearch(['priya', 'aniket'], 'ANIKET')).toEqual(['ANIKET', 'priya']);
    // Same length proves no duplicate was appended.
    expect(addRecentSearch(['priya', 'aniket'], 'aniket')).toHaveLength(2);
  });

  it('matches duplicates after whitespace normalisation', () => {
    expect(addRecentSearch(['aniket sharma'], '  aniket   sharma ')).toEqual([
      'aniket sharma',
    ]);
  });

  it('is bounded — the oldest entries fall off the end', () => {
    const full = Array.from({ length: MAX_RECENT_SEARCHES }, (_, i) => `person${i}`);
    const next = addRecentSearch(full, 'newcomer');
    expect(next).toHaveLength(MAX_RECENT_SEARCHES);
    expect(next[0]).toBe('newcomer');
    expect(next).not.toContain(`person${MAX_RECENT_SEARCHES - 1}`);
  });

  it('repairs garbage input rather than trusting it', () => {
    expect(addRecentSearch(null, 'aniket')).toEqual(['aniket']);
    expect(addRecentSearch(undefined, 'aniket')).toEqual(['aniket']);
    // @ts-expect-error — deliberately proving the runtime guard, not the type.
    expect(addRecentSearch([1, 'priya', null], 'aniket')).toEqual(['aniket', 'priya']);
  });
});

describe('sanitizeRecentSearches', () => {
  it('returns an empty list for anything that is not an array', () => {
    expect(sanitizeRecentSearches(null)).toEqual([]);
    expect(sanitizeRecentSearches('aniket')).toEqual([]);
    expect(sanitizeRecentSearches({ 0: 'aniket' })).toEqual([]);
  });

  it('drops non-strings, short entries and case-insensitive duplicates', () => {
    expect(sanitizeRecentSearches(['aniket', 'ANIKET', 'a', 42, 'priya', ''])).toEqual([
      'aniket',
      'priya',
    ]);
  });

  it('caps at the maximum even when the stored list is longer', () => {
    const oversized = Array.from({ length: MAX_RECENT_SEARCHES + 5 }, (_, i) => `p${i}`);
    expect(sanitizeRecentSearches(oversized)).toHaveLength(MAX_RECENT_SEARCHES);
  });
});

describe('removeRecentSearch', () => {
  it('removes one entry by its case-insensitive text', () => {
    expect(removeRecentSearch(['aniket', 'priya'], 'ANIKET')).toEqual(['priya']);
  });

  it('is a no-op for an entry that is not there', () => {
    expect(removeRecentSearch(['aniket'], 'someone')).toEqual(['aniket']);
  });

  it('does not clear the list for a blank term', () => {
    // A blank term matches nothing; it must not be treated as "remove all".
    expect(removeRecentSearch(['aniket', 'priya'], '   ')).toEqual(['aniket', 'priya']);
  });
});
