/**
 * The reaction model's rules, in plain Node (Phase 38D).
 *
 * What matters is what a chat can misrender silently: a chip whose count is wrong
 * after a toggle, a chip that never disappears when the last person un-reacts, or
 * an order that differs between two devices. Each case names the failure it
 * prevents.
 */

import { describe, expect, it } from 'vitest';

import type { MessageReaction } from '@/api/messages';
import {
  REACTION_CHOICES,
  applyReactionToggle,
  hasReacted,
  reactionSummary,
  sortReactions,
} from '@/features/conversation/reactionModel';

function chip(over: Partial<MessageReaction> = {}): MessageReaction {
  return { emoji: '👍', count: 1, reacted: false, ...over };
}

describe('the reaction set is the one the server accepts', () => {
  it('is the six curated emoji, in the documented order', () => {
    expect(REACTION_CHOICES).toEqual(['👍', '❤️', '😂', '😮', '😢', '🙌']);
  });
});

describe('a toggle moves only the caller’s own row', () => {
  it('adds a chip when the caller had not reacted', () => {
    expect(applyReactionToggle([], '👍')).toEqual([chip({ count: 1, reacted: true })]);
  });

  it('increments a chip another person owns, marking the caller as reacted', () => {
    const result = applyReactionToggle([chip({ count: 2, reacted: false })], '👍');
    expect(result).toEqual([chip({ count: 3, reacted: true })]);
  });

  it('decrements the caller’s chip but keeps it while others remain', () => {
    const result = applyReactionToggle([chip({ count: 3, reacted: true })], '👍');
    expect(result).toEqual([chip({ count: 2, reacted: false })]);
  });

  it('drops the chip when the last reaction leaves', () => {
    const result = applyReactionToggle([chip({ count: 1, reacted: true })], '👍');
    expect(result).toEqual([]);
  });
});

describe('ordering is stable across devices', () => {
  it('puts the most-reacted chip first', () => {
    const sorted = sortReactions([
      chip({ emoji: '❤️', count: 1 }),
      chip({ emoji: '👍', count: 5 }),
    ]);
    expect(sorted.map((c) => c.emoji)).toEqual(['👍', '❤️']);
  });

  it('breaks a tie by the canonical order, not insertion order', () => {
    const sorted = sortReactions([
      chip({ emoji: '🙌', count: 1 }),
      chip({ emoji: '👍', count: 1 }),
      chip({ emoji: '😂', count: 1 }),
    ]);
    expect(sorted.map((c) => c.emoji)).toEqual(['👍', '😂', '🙌']);
  });
});

describe('the helpers the UI reads', () => {
  it('reports whether the caller reacted', () => {
    const chips = [chip({ emoji: '👍', reacted: true }), chip({ emoji: '❤️', reacted: false })];
    expect(hasReacted(chips, '👍')).toBe(true);
    expect(hasReacted(chips, '❤️')).toBe(false);
    expect(hasReacted(undefined, '👍')).toBe(false);
  });

  it('summarises for a screen reader, ordered as rendered', () => {
    const chips = [chip({ emoji: '❤️', count: 1 }), chip({ emoji: '👍', count: 2 })];
    expect(reactionSummary(chips)).toBe('👍 2, ❤️ 1');
    expect(reactionSummary([])).toBe('No reactions');
  });
});
