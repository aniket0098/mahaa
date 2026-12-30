/**
 * Opportunity stories — the horizontal stories section under the header.
 *
 * The list it renders is already merged by `useStoryList`: real stories from
 * `GET /stories` first, then the development-only demo stories, which carry a
 * visible DEMO chip on the bubble itself. This component never decides what
 * exists, so the row has no way of inventing content.
 *
 * Per approved product decisions:
 * - Unread ring (primary colour) vs viewed ring (subtle border)
 * - Tapping a bubble opens the existing `/story/[id]` viewer
 * - The `+ Add Opportunity` bubble is removed per agreed plan
 * - **The first bubble is `YourStoryButton`, which opens `/add-story`** (Phase
 *   12). It used to be a generic Create (+) that opened the *post* composer,
 *   which from a row of stories was the wrong destination.
 * - **A blue `CreatePostButton` (+) sits at the row's left edge, with `Your
 *   story` beside it**, and opens `/add-post`, replacing the removed composer
 *   card — one compact entry for posts, one for stories, and no card between
 *   Stories and the feed.
 * - With demo mode off and no real stories, the honest empty state stands
 */

import { useMemo } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { YourStoryButton } from '@/features/stories/YourStoryButton';
import { CreatePostButton } from '@/features/home/CreatePostButton';
import { styles } from '@/features/home/homeStyles';
import { StoryBubble } from '@/features/stories/StoryBubble';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { groupStoriesByAuthor } from '@/features/stories/storyGroups';
import type { StoryItem } from '@/types/story';

export interface OpportunityStoriesProps {
  /** Real stories from `GET /stories`, with demo stories appended. */
  stories: readonly StoryItem[];
  /**
   * The caller's own name and avatar, for the `Your story` bubble.
   *
   * Threaded in rather than fetched here, so the bubble shows the same identity
   * the header does — one aggregate, one request, no chance of disagreement.
   */
  name: string;
  avatarUrl: string | null;
  status?: 'loading' | 'error' | 'ready';
  errorMessage?: string | null;
  onRetry?: () => void;
}

export function OpportunityStories({
  stories,
  name,
  avatarUrl,
  status = 'ready',
  errorMessage,
  onRetry,
}: OpportunityStoriesProps) {
  const router = useRouter();

  // ONE circle per person: grouping is a pure function of the list, memoised so
  // a parent re-render does not rebuild every group identity. Keyed by
  // `authorPublicId` inside `groupStoriesByAuthor` — never by story id, type
  // or index, which is what used to render three circles for three stories
  // from the same person.
  const groups = useMemo(() => groupStoriesByAuthor(stories), [stories]);

  return (
    <View style={[styles.section, styles.storiesSection]} testID="opportunity-stories">
      <View style={styles.sectionHeader}>
        <AppText variant="h2" weight="semibold" accessibilityRole="header">
          Stories & Opportunities
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="View all opportunities"
          hitSlop={8}
          onPress={() => router.push('/jobs' as never)}>
          <AppText variant="small" weight="medium" tone="accent">
            View all
          </AppText>
        </Pressable>
      </View>

      {status === 'error' ? (
        <StatusBanner
          title="Stories could not load"
          description={errorMessage ?? 'Check your connection and try again.'}
          onRetry={onRetry}
        />
      ) : status === 'loading' ? (
        <View style={styles.storiesNote}>
          <AppText variant="caption" tone="tertiary">
            Loading stories...
          </AppText>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.storyRow}>
        {/* The compact blue Create Post (+) comes first, at the row's left edge,
            and `Your story` follows it — the two entries side by side,
            replacing the removed composer card. */}
        <CreatePostButton />
        <YourStoryButton name={name} avatarUrl={avatarUrl} />
        {groups.map((group) => (
          <StoryBubble
            key={group.authorPublicId}
            group={group}
            onPress={() =>
              // Open by the author's stable public id, not by one story id:
              // the screen resolves the author's current group and resumes at
              // its first unviewed story, so a refetch or a deletion between
              // render and tap cannot open somebody else's story.
              router.push(`/story/${group.authorPublicId}` as never)
            }
          />
        ))}
        </ScrollView>
      )}

      {stories.length === 0 ? (
        <View style={styles.storiesNote}>
          <AppText variant="caption" tone="tertiary">
            No active stories right now. Be the first — tap Your story.
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

