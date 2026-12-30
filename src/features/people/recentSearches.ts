/**
 * Recent people searches — the pure rules behind the suggestion panel's
 * "Recent searches" list.
 *
 * Pure data in, data out: no React, no React Query, no storage, so every rule is
 * testable in plain Node (`recentSearches.test.ts`) and the storage layer below
 * (`recentSearchStore.ts`) can only ever persist a list this module produced.
 *
 * Four rules, and each exists because the naive version was wrong:
 *
 *  - **A recorded search is a *completed* search, not a keystroke.** Only a term
 *    at or above {@link MIN_RECENT_SEARCH_LENGTH} is stored, so a half-typed
 *    fragment does not become history.
 *  - **Whitespace is normalised.** `"  aniket  sharma "` and `"aniket sharma"`
 *    are the same search and must not both occupy the list.
 *  - **Deduplication is case-insensitive, and the newest spelling wins.**
 *    Re-searching a term moves it back to the top rather than appending a
 *    duplicate — "most recent first" is the whole point of the list.
 *  - **The list is bounded.** {@link MAX_RECENT_SEARCHES} keeps it a suggestion
 *    panel rather than a scrollable archive, and bounds the stored payload.
 *
 * Nothing here stores a person, an id or a result — only the text the reader
 * typed. A search for a name is not sensitive the way a credential is, but there
 * is no reason to keep more than the term itself.
 */

/** How many recent searches the list keeps. Older entries fall off the end. */
export const MAX_RECENT_SEARCHES = 8;

/** The shortest term worth remembering — the same floor the lookup itself uses. */
export const MIN_RECENT_SEARCH_LENGTH = 2;

/** Trim the ends and collapse runs of whitespace, so equal searches compare equal. */
export function normalizeSearchTerm(term: string): string {
  return term.trim().replace(/\s+/g, ' ');
}

/** True when a term is substantial enough to be recorded (and shown) as history. */
export function isRecordableSearch(term: string): boolean {
  return normalizeSearchTerm(term).length >= MIN_RECENT_SEARCH_LENGTH;
}

/**
 * Coerce anything that came out of storage into a usable list.
 *
 * Storage is not typed: a value written by an older build, a truncated write or
 * a hand-edited payload must degrade to a clean list rather than render a row
 * that cannot be tapped. Non-strings are dropped, each entry is normalised,
 * short entries and case-insensitive duplicates are removed, order is preserved
 * and the list is capped. An unparsable value is simply an empty history.
 */
export function sanitizeRecentSearches(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const term = normalizeSearchTerm(entry);
    if (term.length < MIN_RECENT_SEARCH_LENGTH) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(term);
    if (out.length >= MAX_RECENT_SEARCHES) break;
  }
  return out;
}

/**
 * Record a completed search, newest first.
 *
 * A term that is too short to search is *not* recorded (the existing list is
 * returned unchanged), because there was never a real search to remember. A term
 * already in the list is moved to the front rather than duplicated.
 */
export function addRecentSearch(
  existing: readonly string[] | null | undefined,
  term: string,
): string[] {
  const base = sanitizeRecentSearches(existing);
  const normalized = normalizeSearchTerm(term);
  if (normalized.length < MIN_RECENT_SEARCH_LENGTH) return base;
  const key = normalized.toLowerCase();
  const rest = base.filter((entry) => entry.toLowerCase() !== key);
  return [normalized, ...rest].slice(0, MAX_RECENT_SEARCHES);
}

/** Drop one entry by its (case-insensitive, whitespace-normalised) text. */
export function removeRecentSearch(
  existing: readonly string[] | null | undefined,
  term: string,
): string[] {
  const key = normalizeSearchTerm(term).toLowerCase();
  if (!key) return sanitizeRecentSearches(existing);
  return sanitizeRecentSearches(existing).filter((entry) => entry.toLowerCase() !== key);
}
