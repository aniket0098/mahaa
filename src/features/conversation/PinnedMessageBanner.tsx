/**
 * PinnedMessageBanner — the pinned-message preview under the conversation header
 * (Phase 38D).
 *
 * Shows the newest pinned message (the server returns pins newest-first): a pin
 * glyph, the sender and a one-line preview. Tapping jumps to the message in the
 * thread; the trailing control unpins it. Both actions are the caller's — the
 * server permits any member of a 1:1 thread to pin and unpin, so the control is
 * honest.
 *
 * Renders nothing when there is no pin, so a thread without pins shows no bar.
 */

import { Pressable, StyleSheet, View } from 'react-native';

import type { PinnedMessage } from '@/api/messages';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { messagePreviewLabel } from '@/features/conversation/messageInteractionModel';
import { colors, layout, spacing } from '@/theme/tokens';

export interface PinnedMessageBannerProps {
  /** The newest pin, or null when the thread has none. */
  pinned: PinnedMessage | null;
  /** Jump to the pinned message in the thread. */
  onOpen: () => void;
  /** Unpin the message. */
  onUnpin: () => void;
}

export function PinnedMessageBanner({ pinned, onOpen, onUnpin }: PinnedMessageBannerProps) {
  if (!pinned) return null;
  const name = pinned.message.sender?.name ?? 'Someone';

  return (
    <View style={styles.wrap} testID="pinned-banner">
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`Pinned message from ${name}. Tap to jump to it.`}
        accessibilityHint="Scrolls the thread to the pinned message"
        style={({ pressed }) => [styles.main, pressed ? styles.pressed : null]}>
        <AppIcon
          name={{ ios: 'pin.fill', android: 'push_pin' }}
          size={16}
          color={colors.colorPrimary}
        />
        <View style={styles.text}>
          <AppText variant="caption" weight="semibold" tone="accent" numberOfLines={1}>
            {`Pinned · ${name}`}
          </AppText>
          <AppText variant="caption" tone="secondary" numberOfLines={1}>
            {messagePreviewLabel(pinned.message)}
          </AppText>
        </View>
      </Pressable>
      <Pressable
        onPress={onUnpin}
        hitSlop={layout.hitSlop}
        accessibilityRole="button"
        accessibilityLabel="Unpin message"
        accessibilityHint="Removes this message from the pinned list"
        testID="pinned-banner-unpin"
        style={({ pressed }) => [styles.unpin, pressed ? styles.pressed : null]}>
        <AppIcon name={{ ios: 'xmark', android: 'close' }} size={16} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    backgroundColor: colors.colorPrimarySubtle,
    borderBottomColor: colors.colorBorder,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  main: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    minHeight: layout.touchTargetSecondary,
    paddingVertical: spacing.xs,
  },
  text: {
    flex: 1,
    gap: 0,
    minWidth: 0,
  },
  unpin: {
    alignItems: 'center',
    height: layout.touchTargetSecondary,
    justifyContent: 'center',
    width: layout.touchTargetSecondary,
  },
  pressed: {
    opacity: 0.7,
  },
});
