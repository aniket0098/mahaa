/**
 * ConversationSearchPanel — the in-thread search surface (Phase 38D).
 *
 * A presenter over `useConversationSearch`: the search box, the running/failed
 * states, the result rows (with the match emphasised) and a "Load more" that
 * walks the server's keyset cursor. It decides nothing about *what* matches — the
 * server does — it only renders the results and reports the row the caller taps
 * so the screen can jump the thread to it.
 *
 * The match emphasis comes from `highlightSegments`, which locates the already
 * known query inside the server's own result text. It never widens the result set.
 */

import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import type { ThreadMessage } from '@/api/messages';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { highlightSegments } from '@/features/conversation/messageInteractionModel';
import type { ConversationSearchState } from '@/features/conversation/useConversationSearch';
import { colors, layout, radius, spacing, typography } from '@/theme/tokens';

export interface ConversationSearchPanelProps {
  state: ConversationSearchState;
  onClose: () => void;
  /** Jump the thread to a chosen result. */
  onSelect: (message: ThreadMessage) => void;
}

function resultTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function ConversationSearchPanel({
  state,
  onClose,
  onSelect,
}: ConversationSearchPanelProps) {
  return (
    <View style={styles.panel} testID="conversation-search">
      <View style={styles.bar}>
        <AppIcon name={{ ios: 'magnifyingglass', android: 'search' }} size={20} />
        <TextInput
          value={state.query}
          onChangeText={state.setQuery}
          placeholder="Search in conversation…"
          placeholderTextColor={colors.colorTextTertiary}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search this conversation"
          accessibilityHint="Type at least two characters to search message text"
          style={styles.input}
          testID="conversation-search-input"
        />
        <Pressable
          onPress={onClose}
          hitSlop={layout.hitSlop}
          accessibilityRole="button"
          accessibilityLabel="Close search"
          testID="conversation-search-close"
          style={({ pressed }) => [styles.close, pressed ? styles.pressed : null]}>
          <AppText variant="caption" weight="semibold" tone="accent">
            Cancel
          </AppText>
        </Pressable>
      </View>

      {state.error ? (
        <View style={styles.bannerWrap}>
          <StatusBanner title="Search failed" description={state.error} onRetry={state.retry} />
        </View>
      ) : null}

      {!state.error && !state.ready ? (
        <View style={styles.centre}>
          <AppText variant="small" tone="secondary">
            Type at least two characters to search this conversation.
          </AppText>
        </View>
      ) : null}

      {!state.error && state.ready && state.loading && state.items.length === 0 ? (
        <View style={styles.centre}>
          <ActivityIndicator size="small" color={colors.colorPrimary} />
        </View>
      ) : null}

      {!state.error && state.ready && !state.loading && state.items.length === 0 ? (
        <View style={styles.centre}>
          <AppText variant="small" tone="secondary">
            {`No messages match “${state.active}”.`}
          </AppText>
        </View>
      ) : null}

      {state.items.length > 0 ? (
        <FlatList
          data={state.items}
          keyExtractor={(message) => message.id}
          keyboardShouldPersistTaps="handled"
          style={styles.list}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => onSelect(item)}
              accessibilityRole="button"
              accessibilityLabel={`Message from ${item.sender?.name ?? 'someone'} on ${resultTime(item.created_at)}`}
              accessibilityHint="Jumps to this message in the conversation"
              testID={`search-result-${item.id}`}
              style={({ pressed }) => [styles.result, pressed ? styles.pressed : null]}>
              <View style={styles.resultHead}>
                <AppText
                  variant="caption"
                  weight="semibold"
                  numberOfLines={1}
                  style={styles.resultName}>
                  {item.sender?.name ?? 'Someone'}
                </AppText>
                <AppText variant="caption" tone="tertiary">
                  {resultTime(item.created_at)}
                </AppText>
              </View>
              <AppText variant="small" tone="secondary" numberOfLines={2}>
                {highlightSegments(item.body ?? '', state.active).map((segment, index) =>
                  segment.match ? (
                    <AppText
                      key={index}
                      variant="small"
                      weight="bold"
                      tone="primary"
                      style={styles.match}>
                      {segment.text}
                    </AppText>
                  ) : (
                    <AppText key={index} variant="small" tone="secondary">
                      {segment.text}
                    </AppText>
                  ),
                )}
              </AppText>
            </Pressable>
          )}
          ListFooterComponent={
            state.hasMore ? (
              state.loadingMore ? (
                <ActivityIndicator size="small" color={colors.colorPrimary} style={styles.more} />
              ) : (
                <AppText
                  variant="small"
                  weight="semibold"
                  tone="accent"
                  accessibilityRole="button"
                  accessibilityLabel="Load more results"
                  onPress={state.loadMore}
                  style={styles.more}>
                  Load more results
                </AppText>
              )
            ) : null
          }
        />
      ) : null}
    </View>
  );
}


const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.colorBgSurface,
    borderBottomColor: colors.colorBorder,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flex: 1,
  },
  bar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  input: {
    backgroundColor: colors.colorBgMuted,
    borderRadius: radius.control,
    color: colors.colorTextPrimary,
    flex: 1,
    fontSize: typography.fontSizeBody,
    minWidth: 0,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  close: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: layout.touchTargetSecondary,
    paddingHorizontal: spacing.xs,
  },
  bannerWrap: {
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  centre: {
    alignItems: 'center',
    padding: spacing.xl,
  },
  list: {
    flex: 1,
  },
  listContent: {
    gap: spacing.xs,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  result: {
    backgroundColor: colors.colorBgMuted,
    borderRadius: radius.control,
    gap: 2,
    padding: spacing.sm,
  },
  resultHead: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'space-between',
  },
  resultName: {
    flexShrink: 1,
  },
  match: {
    backgroundColor: colors.colorPrimarySubtle,
  },
  more: {
    alignSelf: 'center',
    minHeight: layout.touchTargetSecondary,
    paddingVertical: spacing.sm,
    textAlignVertical: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
});

