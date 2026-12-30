/**
 * Reactions — the pure rules for a message's reaction chips (Phase 38D).
 *
 * No React and no network, so every rule is testable in plain Node
 * (`reactionModel.test.ts`). Three ideas live here:
 *
 *  1. **The set is fixed.** `REACTION_CHOICES` is the curated list the picker
 *     shows and the only set the server accepts (a value outside it is a 422).
 *     Keeping the list here means the picker and the model cannot disagree about
 *     what "a reaction" is.
 *  2. **A toggle is a delta on the caller's own row only.** `applyReactionToggle`
 *     produces the *optimistic* chips for one tap: the caller's count goes up (or
 *     down, dropping the chip at zero) and `reacted` flips. It is what makes the
 *     tap feel instant; the server's canonical answer replaces it on 200, and the
 *     previous value is restored on failure.
 *  3. **Ordering is stable.** Chips are most-reacted first, then by the canonical
 *     order of the choice list, so two devices render the same chip order.
 */

import type { MessageReaction } from '@/api/messages';

/**
 * The curated reaction set, in display order. Must match the backend's
 * `ALLOWED_REACTIONS` (`backend/app/schemas/messaging.py`) exactly — an emoji
 * here that the server does not accept would be a chip that can only 422.
 */
export const REACTION_CHOICES: readonly string[] = ['👍', '❤️', '😂', '😮', '😢', '🙌'];

/** Where an emoji sits in the canonical order, for a stable tie-break. */
function canonicalIndex(emoji: string): number {
  const index = REACTION_CHOICES.indexOf(emoji);
  return index === -1 ? REACTION_CHOICES.length : index;
}

/** Sort chips: most reactions first, then the canonical order. */
export function sortReactions(reactions: readonly MessageReaction[]): MessageReaction[] {
  return [...reactions].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return canonicalIndex(a.emoji) - canonicalIndex(b.emoji);
  });
}

/** True when the caller has already reacted with `emoji`. */
export function hasReacted(
  reactions: readonly MessageReaction[] | undefined,
  emoji: string,
): boolean {
  return (reactions ?? []).some((reaction) => reaction.emoji === emoji && reaction.reacted);
}

/**
 * The optimistic chips after the caller toggles `emoji` on one message.
 *
 * If the caller had it, their count decrements and the chip is dropped when it
 * reaches zero; otherwise a chip appears (or increments) with `reacted = true`.
 * Only the caller's own row moves — a chip other people own never disappears
 * from their perspective, only its count. The result is re-sorted so the chip the
 * caller just touched can rise to the front, exactly as the server will order it.
 */
export function applyReactionToggle(
  reactions: readonly MessageReaction[] | undefined,
  emoji: string,
): MessageReaction[] {
  const current = reactions ?? [];
  const existing = current.find((reaction) => reaction.emoji === emoji);

  if (!existing) {
    return sortReactions([...current, { emoji, count: 1, reacted: true }]);
  }

  if (existing.reacted) {
    const nextCount = existing.count - 1;
    if (nextCount <= 0) {
      return sortReactions(current.filter((reaction) => reaction.emoji !== emoji));
    }
    return sortReactions(
      current.map((reaction) =>
        reaction.emoji === emoji
          ? { emoji, count: nextCount, reacted: false }
          : reaction,
      ),
    );
  }

  return sortReactions(
    current.map((reaction) =>
      reaction.emoji === emoji
        ? { emoji, count: reaction.count + 1, reacted: true }
        : reaction,
    ),
  );
}

/**
 * A screen-reader label for the chip row: "👍 2, ❤️ 1", or "No reactions".
 * Ordered as the chips render, so the spoken summary matches the visual one.
 */
export function reactionSummary(reactions: readonly MessageReaction[] | undefined): string {
  const chips = sortReactions(reactions ?? []);
  if (chips.length === 0) return 'No reactions';
  return chips.map((reaction) => `${reaction.emoji} ${reaction.count}`).join(', ');
}
