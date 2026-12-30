/**
 * ReactionPicker — the one-row chooser for a message's reaction (Phase 38D).
 *
 * A fixed six-emoji row (the server's own set — see `reactionModel.REACTION_CHOICES`),
 * each cell a real 48dp touch target. It is deliberately not the OS emoji keyboard:
 * the reaction set is a curated, bounded one the backend accepts, so offering the
 * whole Unicode catalogue would be offering taps that can only 422.
 *
 * Purely presentational — it reports the chosen emoji and nothing else; the screen
 * owns the optimistic update and the request.
 */

import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { REACTION_CHOICES } from '@/features/conversation/reactionModel';
import { colors, layout, radius, spacing } from '@/theme/tokens';

export interface ReactionPickerProps {
  /** Called with the emoji the caller chose. */
  onPick: (emoji: string) => void;
  /** The set to offer; defaults to the canonical list. Overridable for tests. */
  choices?: readonly string[];
}

export function ReactionPicker({ onPick, choices = REACTION_CHOICES }: ReactionPickerProps) {
  return (
    <View style={styles.row} accessibilityRole="toolbar" testID="reaction-picker">
      {choices.map((emoji) => (
        <Pressable
          key={emoji}
          onPress={() => onPick(emoji)}
          accessibilityRole="button"
          accessibilityLabel={`React with ${emoji}`}
          accessibilityHint="Adds or removes your reaction to this message"
          testID={`reaction-choice-${emoji}`}
          style={({ pressed }) => [styles.cell, pressed ? styles.cellPressed : null]}>
          <AppText variant="h3" accessibilityElementsHidden importantForAccessibility="no">
            {emoji}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    backgroundColor: colors.colorBgSurface,
    borderColor: colors.colorBorder,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  cell: {
    alignItems: 'center',
    borderRadius: radius.full,
    height: layout.touchTargetPrimary,
    justifyContent: 'center',
    width: layout.touchTargetPrimary,
  },
  cellPressed: {
    backgroundColor: colors.colorBgMuted,
  },
});
