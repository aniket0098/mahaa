/**
 * ReplyPreview — the strip above the composer that shows what a reply will quote
 * (Phase 38D).
 *
 * It reads the message being replied to (the one the caller long-pressed, still
 * held client-side as a `ThreadMessage`) and shows its sender and a one-line
 * preview, with a cancel affordance. The reply *relationship* itself is not
 * carried here — the composer sends `reply_to_message_id` and the server resolves
 * the reference, so this strip is presentation only.
 */

import { Pressable, StyleSheet, View } from 'react-native';

import type { ThreadMessage } from '@/api/messages';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { messagePreviewLabel } from '@/features/conversation/messageInteractionModel';
import { colors, layout, radius, spacing } from '@/theme/tokens';

export interface ReplyPreviewProps {
  /** The message this reply will quote. */
  message: ThreadMessage;
  onCancel: () => void;
}

export function ReplyPreview({ message, onCancel }: ReplyPreviewProps) {
  const name = message.sender?.name ?? 'Someone';
  return (
    <View style={styles.strip} testID="composer-reply-preview">
      <View style={styles.bar} />
      <View style={styles.body}>
        <AppText variant="caption" weight="semibold" tone="accent" numberOfLines={1}>
          {`Replying to ${name}`}
        </AppText>
        <AppText variant="caption" tone="secondary" numberOfLines={1}>
          {messagePreviewLabel(message)}
        </AppText>
      </View>
      <Pressable
        onPress={onCancel}
        hitSlop={layout.hitSlop}
        accessibilityRole="button"
        accessibilityLabel="Cancel reply"
        accessibilityHint="Removes the reply and returns to a normal message"
        testID="composer-reply-cancel"
        style={({ pressed }) => [styles.cancel, pressed ? styles.pressed : null]}>
        <AppIcon name={{ ios: 'xmark', android: 'close' }} size={18} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    alignItems: 'center',
    backgroundColor: colors.colorBgMuted,
    borderRadius: radius.control,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.sm,
  },
  bar: {
    backgroundColor: colors.colorPrimary,
    borderRadius: 2,
    height: '100%',
    minHeight: 28,
    width: 3,
  },
  body: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  cancel: {
    alignItems: 'center',
    height: layout.touchTargetSecondary,
    justifyContent: 'center',
    width: layout.touchTargetSecondary,
  },
  pressed: {
    opacity: 0.7,
  },
});
