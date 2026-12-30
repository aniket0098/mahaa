/**
 * useConversationSearch — the in-thread search data hook (Phase 38D).
 *
 * Owns the debounce and the query; the screen owns nothing but the open/closed
 * state of the panel. Three rules:
 *
 *  1. **Debounced, and only from two characters.** A request per keystroke would
 *     hammer the server for a query nobody finished typing, and a one-character
 *     ILIKE matches nearly everything — noise, not search.
 *  2. **Server-side.** The results are `GET /conversations/{id}/search?q=`; the
 *     client never filters the history it happens to hold, which would silently
 *     miss everything outside the loaded pages.
 *  3. **Paged with the same keyset contract as the thread.** "Load more" walks
 *     one cursor backwards through matches, accumulated the same way the thread's
 *     older pages are.
 */

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { searchMessages, type ThreadMessage } from '@/api/messages';
import { ApiError } from '@/api/errors';
import { messagingQueryKeys } from '@/realtime/queryBridge';

/** Two characters: one is a wildcard in everything but name. */
export const SEARCH_MIN_CHARS = 2;
const DEBOUNCE_MS = 300;
const SEARCH_LIMIT = 30;

/** A stable empty list, so a query with no accumulated pages keeps one identity. */
const NO_ITEMS: ThreadMessage[] = [];

/** Pages accumulated for one search, tagged with the query they belong to. */
interface AccumulatedPages {
  key: string;
  items: ThreadMessage[];
  cursor: string | null;
}


export interface ConversationSearchState {
  query: string;
  setQuery: (next: string) => void;
  /** The trimmed, debounced query the results below belong to. */
  active: string;
  /** True once the query is long enough to search. */
  ready: boolean;
  items: ThreadMessage[];
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  hasMore: boolean;
  loadMore: () => void;
  retry: () => void;
}

export function useConversationSearch(conversationId: string | null): ConversationSearchState {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState('');
  /**
   * Older pages, accumulated exactly like the thread's own "load older" stack —
   * **keyed by the query they belong to**. A new query needs no effect to reset
   * them: pages accumulated for a different query are simply not read, so the
   * reset is *derived* rather than a cascading `setState` in an effect (which
   * React warns against and which would render twice on every keystroke settle).
   */
  const [extra, setExtra] = useState<AccumulatedPages>({
    key: '',
    items: NO_ITEMS,
    cursor: null,
  });
  const [loadingMore, setLoadingMore] = useState(false);

  // Debounce; a trimmed query of less than the minimum is treated as inactive.
  // The `setActive` runs inside the timeout callback, not synchronously in the
  // effect body, so it cannot cascade a render on mount.
  useEffect(() => {
    const handle = setTimeout(() => {
      const trimmed = query.trim();
      setActive(trimmed.length >= SEARCH_MIN_CHARS ? trimmed : '');
    }, DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [query]);

  const ready = conversationId !== null && active.length >= SEARCH_MIN_CHARS;

  const first = useQuery({
    queryKey: messagingQueryKeys.search(conversationId ?? '', active),
    queryFn: () => searchMessages(conversationId as string, active, { limit: SEARCH_LIMIT }),
    enabled: ready,
    retry: false,
  });

  // The accumulated pages that belong to the *current* query; a stale key reads as
  // empty without touching state.
  const accumulated: AccumulatedPages =
    extra.key === active ? extra : { key: active, items: NO_ITEMS, cursor: null };

  const items = useMemo(
    () => [...(first.data?.items ?? NO_ITEMS), ...accumulated.items],
    [first.data, accumulated.items],
  );

  const loadMore = () => {
    if (!conversationId || !ready || loadingMore) return;
    const next = accumulated.cursor ?? first.data?.next_cursor ?? null;
    if (!next) return;
    setLoadingMore(true);
    searchMessages(conversationId, active, { cursor: next, limit: SEARCH_LIMIT })
      .then((page) => {
        setExtra((held) => {
          const base = held.key === active ? held : { key: active, items: NO_ITEMS, cursor: null };
          return {
            key: active,
            items: [...base.items, ...page.items],
            cursor: page.next_cursor,
          };
        });
      })
      .catch(() => undefined)
      .finally(() => setLoadingMore(false));
  };

  return {
    query,
    setQuery,
    active,
    ready,
    items,
    loading: first.isPending || first.isFetching,
    loadingMore,
    error: first.isError
      ? first.error instanceof ApiError
        ? first.error.message
        : 'Search could not be completed. Check your connection and retry.'
      : null,
    hasMore: accumulated.cursor !== null || first.data?.has_more === true,
    loadMore,
    retry: () => {
      void first.refetch();
    },
  };
}
