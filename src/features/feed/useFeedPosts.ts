/**
 * `useFeedPosts` — the one place the Community Feed decides what exists.
 *
 * Mirrors `features/stories/useStoryList.ts`: the rendered list is not only a
 * function of the API response, because local session state (saves and hidden
 * posts) must re-render the feed. `useSyncExternalStore` subscribes to the
 * local engagement module and recomputes the real API rows against that version.
 *
 * **No demo request or demo row is made here.** The real posts come exclusively
 * from the hook's `/posts` query. If nobody has published anything, the honest
 * empty state stands: nothing is invented to fill the feed.
 */

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fetchPosts } from '@/api/posts';
import { queryKeys } from '@/api/queryKeys';
import { primeMediaAuth } from '@/api/media';
import {
  countByCategory,
  filterFeed,
  type FeedCategory,
  type FeedFilter,
  type FeedPost,
} from './feedModel';
import {
  getLocalEngagementVersion,
  snapshotLocalEngagement,
  subscribeLocalEngagement,
} from './localEngagement';

/** How many posts the first fetch asks for. The feed paginates later. */
const FEED_PAGE_SIZE = 50;

export interface FeedView {
  /** Hidden posts removed, then the active filter applied. */
  posts: FeedPost[];
  /** How many real posts the feed holds before the filter — for the empty state. */
  total: number;
  /** Per-category totals, so an empty filter can say how many posts exist elsewhere. */
  categoryCounts: Record<FeedCategory, number>;
  /** Status of the real `/posts` request, which the section reports on. */
  status: 'loading' | 'error' | 'ready';
  /** The server's own message when the feed request failed. */
  errorMessage: string | null;
  /** Re-run the real `/posts` request. */
  refetch: () => Promise<unknown>;
}

/**
 * `useFeedPosts` — the one place the Community Feed decides what exists.
 *
 * One source:
 *
 *  **Real posts** from `GET /posts` — the community feed, newest first. This is
 *  the only source a published post reaches, so a post appears here only
 *  because the server said so.
 *
 * **Profile records are deliberately NOT a source.** This hook used to merge the
 * profile-record mapper in beside the real posts, which put a candidate's
 * projects, certifications, achievements and education into the feed as though
 * they had been published. That is the opposite of the product rule: profile
 * data belongs on Profile, and Home is where somebody *chooses* to publish. A
 * person who added a project to their CV did not ask for a post, and a feed that
 * shows them one is showing them something they never sent. To put a project
 * here they now compose a post deliberately.
 *
 * The mapper itself still lives in `feedModel.ts` because the mapping is real
 * and tested; it is simply no longer a feed source, and
 * `feedIsolation.test.ts` asserts this file does not reach it.
 *
 * Filtering is client-side over that merged list, so switching a chip needs no
 * request and the list can never disagree with the filter bar.
 */
export function useFeedPosts(filter: FeedFilter): FeedView {
  // Subscribing re-renders the section when a like, save, or hide changes. The
  // subscription is the dependency; the values themselves are read from the
  // module store during render rather than from a snapshot, so the list can
  // never be one render behind the state that produced it.
  useSyncExternalStore(
    subscribeLocalEngagement,
    getLocalEngagementVersion,
    getLocalEngagementVersion,
  );

  const postsQuery = useQuery({
    queryKey: queryKeys.posts,
    queryFn: () => fetchPosts({ limit: FEED_PAGE_SIZE }),
  });

  // Fill the in-memory token cache the feed's image components attach to their
  // requests: the API serves media bytes only to the uploader, so an image in a
  // post card cannot be loaded as a plain public URL.
  useEffect(() => {
    void primeMediaAuth();
  }, []);

  const version = getLocalEngagementVersion();
  const { hidden } = snapshotLocalEngagement();
  // The list identity recomputes only when the data, the filter, or the
  // engagement-store version changes — never on a parent re-render.
  // `hidden` is read inside the memo from the same store version the memo
  // declares as a dependency, so the list can never be one render behind.
  const merged = useMemo(
    () =>
      (postsQuery.data ?? []).filter((post) => !hidden.has(post.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [postsQuery.data, filter, version],
  );

  return {
    posts: filterFeed(merged, filter),
    total: merged.length,
    categoryCounts: countByCategory(merged),
    status: postsQuery.isPending ? 'loading' : postsQuery.isError ? 'error' : 'ready',
    errorMessage: postsQuery.error instanceof Error ? postsQuery.error.message : null,
    refetch: postsQuery.refetch,
  };
}
