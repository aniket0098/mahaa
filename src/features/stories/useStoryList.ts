/**
 * `useStoryList` — the one place the stories row, the viewer, and the story
 * route agree on which stories exist.
 *
 * Stories must be real server records. Demo presentation is intentionally not
 * merged here: a story bubble can only represent a row returned by `/stories`.
 */
import type { Story, StoryItem } from '@/types/story';

/** Stable identity, so an absent response stays absent rather than churning. */
const NO_STORIES: readonly Story[] = [];

export function useStoryList(stories: readonly Story[] | undefined): StoryItem[] {
  return [...(stories ?? NO_STORIES)];
}
