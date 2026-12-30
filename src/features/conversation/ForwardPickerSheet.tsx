/**
 * ForwardPickerSheet — choose the conversation a message is forwarded into
 * (Phase 38D).
 *
 * A bottom sheet over a dimmed scrim, listing the caller's other conversations
 * (the current one is excluded — forwarding into the thread you are reading is not
 * a useful action). Each row names the other participant and previews the thread.
 *
 * Purely presentational: the screen passes the conversation list it already
 * holds (`GET /conversations`), a loading/error state, and the row the caller
 * chose. The forward itself is `POST /messages/{id}/forward`, which re-proves
 * membership on the server.
 */

import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';

import type { Conversation } from '@/api/messages';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { otherParticipant } from '@/features/conversation/conversationModel';
import { messagePreviewLabel } from '@/features/conversation/messageInteractionModel';
import { colors, layout, radius, spacing } from '@/theme/tokens';

export interface ForwardPickerSheetProps {
  visible: boolean;
  /** The thread being read — excluded from the list. */
  currentConversationId: string;
  selfUserId: string | null;
  conversations: readonly Conversation[];
  loading: boolean;
  error: string | null;
  /** The id currently being forwarded to, while the request is in flight. */
  busyId: string | null;
  onSelect: (conversationId: string) => void;
  onClose: () => void;
}

export function ForwardPickerSheet({
  visible,
  currentConversationId,
  selfUserId,
  conversations,
  loading,
  error,
  busyId,
  onSelect,
  onClose,
}: ForwardPickerSheetProps) {
  if (!visible) return null;

  const targets = conversations.filter((conversation) => conversation.id !== currentConversationId);

  return (
    <View style={styles.scrim}>
      <Pressable
        style={styles.scrimFill}
        accessibilityRole="button"
        accessibilityLabel="Cancel forwarding"
        onPress={onClose}
      />
      <View style={styles.sheet} testID="forward-picker">
        <AppText variant="h3" tone="primary" style={styles.title}>
          Forward to
        </AppText>

        {error ? (
          <View style={styles.errorWrap}>
            <StatusBanner title="Forward failed" description={error} />
          </View>
        ) : null}

        {loading ? (
          <ActivityIndicator size="small" color={colors.colorPrimary} style={styles.loading} />
        ) : targets.length === 0 ? (
          <AppText variant="small" tone="secondary" style={styles.empty}>
            You have no other conversations to forward this to.
          </AppText>
        ) : (
          <FlatList
            data={targets}
            keyExtractor={(conversation) => conversation.id}
            style={styles.list}
            renderItem={({ item }) => {
              const person = otherParticipant(item.members, selfUserId);
              const name = person?.name ?? 'Conversation';
              const busy = busyId === item.id;
              return (
                <Pressable
                  onPress={() => onSelect(item.id)}
                  disabled={busyId !== null}
                  accessibilityRole="button"
                  accessibilityLabel={`Forward to ${name}`}
                  accessibilityState={{ busy, disabled: busyId !== null }}
                  testID={`forward-target-${item.id}`}
                  style={({ pressed }) => [
                    styles.row,
                    busyId !== null ? styles.rowDisabled : null,
                    pressed ? styles.pressed : null,
                  ]}>
                  <Avatar name={name} src={person?.avatar_url ?? null} size={40} />
                  <View style={styles.rowText}>
                    <AppText variant="body" weight="semibold" numberOfLines={1}>
                      {name}
                    </AppText>
                    {item.last_message ? (
                      <AppText variant="caption" tone="secondary" numberOfLines={1}>
                        {messagePreviewLabel(item.last_message)}
                      </AppText>
                    ) : null}
                  </View>
                  {busy ? <ActivityIndicator size="small" color={colors.colorPrimary} /> : null}
                </Pressable>
              );
            }}
          />
        )}

        <Pressable
          onPress={onClose}
          disabled={busyId !== null}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          style={({ pressed }) => [styles.cancel, pressed ? styles.pressed : null]}>
          <AppText variant="body" weight="semibold" tone="secondary">
            Cancel
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    bottom: 0,
    justifyContent: 'flex-end',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  scrimFill: {
    backgroundColor: colors.colorOverlay,
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  sheet: {
    backgroundColor: colors.colorBgSurface,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    maxHeight: '70%',
    paddingBottom: spacing.lg,
    paddingTop: spacing.md,
  },
  title: {
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  errorWrap: {
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  loading: {
    paddingVertical: spacing.xl,
  },
  empty: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  list: {
    flexGrow: 0,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    minHeight: layout.topbarHeight,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  rowDisabled: {
    opacity: 0.5,
  },
  rowText: {
    flex: 1,
    gap: 0,
    minWidth: 0,
  },
  cancel: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
    minHeight: layout.touchTargetPrimary,
  },
  pressed: {
    opacity: 0.8,
  },
});

