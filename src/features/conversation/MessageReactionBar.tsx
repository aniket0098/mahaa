/**
 * MessageReactionBar — the chips shown under a bubble (Phase 38D).
 *
 * One chip per emoji: the glyph, its count, and whether the caller is one of the
 * reactors (which draws it highlighted). Tapping a chip toggles *the caller's own*
 * reaction for that emoji — the only row they may change — so the chips are the
 * add/remove affordance after the first reaction, and the `ReactionPicker` is how
 * the first one is added.
 *
 * Renders nothing when there are no reactions, so a clean thread shows no empty
 * row. State is the server's; this component only renders and reports a tap.
 */

import { Pressable, StyleSheet, View } from 'react-native';

import type { MessageReaction } from '@/api/messages';
import { AppText } from '@/components/ui/AppText';
import { sortReactions } from '@/features/conversation/reactionModel';
import { colors, layout, radius, spacing } from '@/theme/tokens';

export interface MessageReactionBarProps {
  reactions: readonly MessageReaction[] | undefined;
  /** Toggle the caller's own reaction for `emoji`. */
  onToggle: (emoji: string) => void;
  /** Outgoing bubbles place the row on the right; incoming on the left. */
  outgoing: boolean;
}

export function MessageReactionBar({ reactions, onToggle, outgoing }: MessageReactionBarProps) {
  const chips = sortReactions(reactions ?? []);
  if (chips.length === 0) return null;

  return (
    <View
      style={[styles.row, outgoing ? styles.rowOutgoing : styles.rowIncoming]}
      testID="message-reactions">
      {chips.map((reaction) => (
        <Pressable
          key={reaction.emoji}
          onPress={() => onToggle(reaction.emoji)}
          hitSlop={layout.hitSlop}
          accessibilityRole="button"
          accessibilityState={{ selected: reaction.reacted }}
          accessibilityLabel={
            reaction.reacted
              ? `${reaction.emoji} reaction, ${reaction.count}. You reacted. Tap to remove.`
              : `${reaction.emoji} reaction, ${reaction.count}. Tap to add yours.`
          }
          testID={`reaction-chip-${reaction.emoji}`}
          style={({ pressed }) => [
            styles.chip,
            reaction.reacted ? styles.chipMine : null,
            pressed ? styles.chipPressed : null,
          ]}>
          <AppText variant="caption" accessibilityElementsHidden importantForAccessibility="no">
            {reaction.emoji}
          </AppText>
          <AppText
            variant="caption"
            weight="semibold"
            tone={reaction.reacted ? 'accent' : 'secondary'}
            accessibilityElementsHidden
            importantForAccessibility="no">
            {String(reaction.count)}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  rowIncoming: {
    justifyContent: 'flex-start',
  },
  rowOutgoing: {
    justifyContent: 'flex-end',
  },
  chip: {
    alignItems: 'center',
    backgroundColor: colors.colorBgMuted,
    borderColor: colors.colorBorder,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 3,
    minHeight: 32,
    paddingHorizontal: spacing.sm,
  },
  chipMine: {
    backgroundColor: colors.colorPrimarySubtle,
    borderColor: colors.colorPrimary,
  },
  chipPressed: {
    opacity: 0.75,
  },
});
