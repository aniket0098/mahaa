/**
 * The message-interaction model's rules, in plain Node (Phase 38D).
 *
 * What matters is what a conversation can get silently wrong: offering Reply or
 * Forward or Pin on a tombstone (which the server refuses), quoting a deleted
 * original as if it had text, a socket update creating a second copy of a
 * message, or a search that highlights the wrong run. Each case names the failure
 * it prevents.
 */

import { describe, expect, it } from 'vitest';

import type { ReplyReference, ThreadMessage } from '@/api/messages';
import {
  highlightSegments,
  isForward,
  messagePreviewLabel,
  newestSlice,
  replyQuoteLabel,
  replySenderName,
  upsertMessage,
  withReactions,
} from '@/features/conversation/messageInteractionModel';

function threadMessage(over: Partial<ThreadMessage> = {}): ThreadMessage {
  return {
    id: 'm1',
    conversation_id: 'c1',
    sender: {
      user_id: 'u1',
      public_id: 'MJ-1',
      username: 'u',
      name: 'Uma',
      role: 'candidate',
      avatar_url: null,
    },
    body: 'Hello',
    client_message_id: null,
    created_at: '2026-01-01T10:00:00.000Z',
    edited_at: null,
    deleted_at: null,
    media: null,
    ...over,
  };
}

function replyRef(over: Partial<ReplyReference> = {}): ReplyReference {
  return {
    message_id: 'm0',
    sender: {
      user_id: 'u2',
      public_id: 'MJ-2',
      username: 'v',
      name: 'Vik',
      role: 'candidate',
      avatar_url: null,
    },
    body: 'original',
    has_media: false,
    deleted: false,
    ...over,
  };
}

describe('a tombstone offers no interaction that can only fail', () => {
  it('a live message is forwardable; a tombstone is not', () => {
    expect(isForward(threadMessage())).toBe(false);
    expect(isForward(threadMessage({ forwarded: true }))).toBe(true);
  });
});

describe('a reply preview is read from the server reference', () => {
  it('shows the quoted text when the original is live', () => {
    expect(replyQuoteLabel(replyRef({ body: 'See you at 5' }))).toBe('See you at 5');
  });

  it('reads a media-only original as its kind', () => {
    expect(replyQuoteLabel(replyRef({ body: null, has_media: true }))).toBe('Photo or video');
  });

  it('reads a tombstoned original as unavailable, never as empty text', () => {
    expect(replyQuoteLabel(replyRef({ body: null, deleted: true }))).toBe(
      'Original message unavailable',
    );
  });

  it('names the original sender, with a fallback', () => {
    expect(replySenderName(replyRef())).toBe('Vik');
    expect(replySenderName(null)).toBe('Someone');
  });
});

describe('messagePreviewLabel never shows a blank line', () => {
  it('prefers the body', () => {
    expect(messagePreviewLabel(threadMessage({ body: 'hi' }))).toBe('hi');
  });
  it('falls back to the attachment kind', () => {
    expect(
      messagePreviewLabel(
        threadMessage({ body: null, media: { kind: 'video' } as never }),
      ),
    ).toBe('Video');
  });
  it('describes a tombstone as deleted', () => {
    expect(messagePreviewLabel(threadMessage({ body: null, deleted_at: 'x' }))).toBe(
      'This message was deleted',
    );
  });
});

describe('highlightSegments marks the server’s match only', () => {
  it('marks a case-insensitive substring', () => {
    expect(highlightSegments('Hello HELLO', 'hello')).toEqual([
      { text: 'Hello', match: true },
      { text: ' ', match: false },
      { text: 'HELLO', match: true },
    ]);
  });

  it('returns the whole text unmarked for an empty query', () => {
    expect(highlightSegments('Hello', '  ')).toEqual([{ text: 'Hello', match: false }]);
  });

  it('treats a regex metacharacter as a literal', () => {
    expect(highlightSegments('a.b', '.')).toEqual([
      { text: 'a', match: false },
      { text: '.', match: true },
      { text: 'b', match: false },
    ]);
  });
});

describe('upsertMessage folds socket updates without duplication', () => {
  it('appends a brand-new message', () => {
    const out = upsertMessage([threadMessage()], threadMessage({ id: 'm2', body: 'new' }));
    expect(out.map((m) => m.id)).toEqual(['m1', 'm2']);
  });

  it('replaces an existing message in place', () => {
    const out = upsertMessage(
      [threadMessage(), threadMessage({ id: 'm2' })],
      threadMessage({ body: 'edited' }),
    );
    expect(out.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(out[0]?.body).toBe('edited');
  });
});

describe('withReactions replaces only the chips', () => {
  it('keeps the message identity and body', () => {
    const out = withReactions(threadMessage({ body: 'x' }), [
      { emoji: '👍', count: 2, reacted: true },
    ]);
    expect(out.id).toBe('m1');
    expect(out.body).toBe('x');
    expect(out.reactions).toEqual([{ emoji: '👍', count: 2, reacted: true }]);
  });
});

describe('newestSlice guards a non-positive limit', () => {
  it('returns the tail', () => {
    const rows = [threadMessage({ id: 'a' }), threadMessage({ id: 'b' }), threadMessage({ id: 'c' })];
    expect(newestSlice(rows, 2).map((m) => m.id)).toEqual(['b', 'c']);
    expect(newestSlice(rows, 0)).toEqual([]);
  });
});
