/**
 * `useRecentSearches` — the recent-people-search list a suggestion panel shows.
 *
 * Thin React state over `recentSearches.ts` (the pure rules) and
 * `recentSearchStore.ts` (the device storage). It owns nothing else: no network,
 * no React Query, because a recent search is local device state and has no
 * server route to invalidate.
 */

import { useCallback, useEffect, useState } from 'react';

import {
  addRecentSearch,
  removeRecentSearch,
  sanitizeRecentSearches,
} from '@/features/people/recentSearches';
import { recentSearchStore } from '@/features/people/recentSearchStore';


export interface RecentSearchTermList {
  recent: string[];
  isLoaded: boolean;
}

export interface RecentSearchesView extends RecentSearchTermList {
  /** Record a completed search. A term too short to search is a no-op. */
  record: (term: string) => void;
  /** Drop one entry by its text. */
  remove: (term: string) => void;
  /** Forget the whole list. */
  clear: () => void;
}

/** Cheap identity compare so a no-op update does not re-render or re-write. */
function sameList(a: readonly string[], b: readonly string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((entry, index) => entry === b[index]);
}

/**
 * The recent-search list, read once on mount and written back on every change.
 *
 * The list is local device state, not server state, so it is deliberately not a
 * React Query cache: nothing invalidates it, nothing refetches it, and a failed
 * write only means the history does not persist — never a visible error. All
 * three updaters are stable (`useCallback` with no dependencies), so a screen
 * that renders the list cannot repaint it merely because the list changed.
 */
export function useRecentSearches(): RecentSearchesView {
  const [state, setState] = useState<RecentSearchTermList>({ recent: [], isLoaded: false });

  useEffect(() => {
    let active = true;
    void recentSearchStore.get().then((stored) => {
      if (!active) return;
      setState({ recent: sanitizeRecentSearches(stored), isLoaded: true });
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist whenever the list changes after the initial read. Writes are
  // idempotent, so the write-back of the just-read list is harmless.
  useEffect(() => {
    if (!state.isLoaded) return;
    void recentSearchStore.set(state.recent);
  }, [state.isLoaded, state.recent]);

  const record = useCallback((term: string) => {
    setState((current) => {
      const next = addRecentSearch(current.recent, term);
      return sameList(next, current.recent) ? current : { ...current, recent: next };
    });
  }, []);

  const remove = useCallback((term: string) => {
    setState((current) => {
      const next = removeRecentSearch(current.recent, term);
      return sameList(next, current.recent) ? current : { ...current, recent: next };
    });
  }, []);

  const clear = useCallback(() => {
    setState((current) => (current.recent.length === 0 ? current : { ...current, recent: [] }));
  }, []);

  return { recent: state.recent, isLoaded: state.isLoaded, record, remove, clear };
}
