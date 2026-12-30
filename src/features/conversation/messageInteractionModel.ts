/**
 * Message interactions — the pure rules for reply, forward, pin, and the
 * in-thread search highlights (Phase 38D).
 *
 * No React and no network, so every rule is testable in plain Node
 * (`messageInteractionModel.test.ts`). The ideas here:
 *
 *  1. **A live message can be replied to, forwarded and pinned; a tombstone
 *     cannot.** The server enforces each (a deleted target is a 404), so the UI
 *     must not offer an action that can only fail — the same reasoning
 *     `conversationModel.canEdit` already applies to edit and delete.
 *  2. **A reply preview is read from the server's own reference**, never from a
 *     local copy of the quoted message: `ReplyReference` already carries the
 *     truncated body, the `has_media` flag and the `deleted` flag, so the client
 *     renders "original message unavailable" from a server fact.
 *  3. **Search highlights are computed from the server's match**, not by
 *     re-implementing the query. The client only decides *where* the already-known
 *     query appears so it can bold it — the set of results is the server's.
 *  4. **Caching a socket update is membership, not sorting.** `upsertMessage`
 *     replaces a message in place by id (an edit, a reaction, a tombstone) or
 *     appends a new one; it never re-sorts, because a reconnect refetch is what
 *     re-establishes server order and a local sort could fight a paginated
 *     thread's own ordering.
 */

import type { MessageReaction, ReplyReference, ThreadMessage } from '@/api/messages';
import { isDeleted } from '@/features/conversation/conversationModel';

/** True when a message was produced by forwarding another. */
export function isForward(message: ThreadMessage): boolean {
  return message.forwarded === true;
}

/** True when the caller may quote this message in a reply. */
export function canReply(message: ThreadMessage): boolean {
  return !isDeleted(message);
}

/** True when the caller may forward this message into another thread. */
export function canForward(message: ThreadMessage): boolean {
  return !isDeleted(message);
}

/** True when the caller may pin this message. */
export function canPin(message: ThreadMessage): boolean {
  return !isDeleted(message);
}

/** Whether a message currently carries any reaction chips. */
export function hasReactions(message: ThreadMessage): boolean {
  return (message.reactions ?? []).length > 0;
}

/**
 * The one short line a reply strip (in the composer) or a reply context (in a
 * bubble) shows for the quoted message.
 *
 * A tombstoned original reads as "Original message unavailable" from the server's
 * `deleted` flag; a media-only original reads as its kind, because there is no
 * text to show and an empty line would read as a bug.
 */
export function replyQuoteLabel(reply: ReplyReference | null | undefined): string {
  if (!reply) return '';
  if (reply.deleted) return 'Original message unavailable';
  if (reply.body) return reply.body;
  if (reply.has_media) return 'Photo or video';
  return 'Original message unavailable';
}

/** The sender's display name for a reply context, with a neutral fallback. */
export function replySenderName(reply: ReplyReference | null | undefined): string {
  return reply?.sender?.name ?? 'Someone';
}

/** The text a preview uses for a message (list row, pinned banner, forward list). */
export function messagePreviewLabel(message: ThreadMessage): string {
  if (isDeleted(message)) return 'This message was deleted';
  if (message.body && message.body.length > 0) return message.body;
  if (message.media?.kind === 'video') return 'Video';
  if (message.media?.kind === 'image') return 'Photo';
  if (isForward(message)) return 'Forwarded message';
  return 'Message';
}

/** One piece of a highlighted text run. */
export interface HighlightSegment {
  text: string;
  /** True when this run is part of a match and should be emphasised. */
  match: boolean;
}

/** Escape a string so it is a literal pattern, not a regex. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Split `text` into runs, marking the ones that match `query` (case-insensitive).
 *
 * An empty or whitespace-only query, or one that does not appear, returns the
 * whole text as a single non-match run — the caller renders it unchanged rather
 * than guessing. The match is the *server's* match re-located for display; this
 * never decides what is a result.
 */
export function highlightSegments(text: string, query: string): HighlightSegment[] {
  const trimmed = query.trim();
  if (!trimmed || !text) return [{ text, match: false }];

  const pattern = new RegExp(escapeRegExp(trimmed), 'gi');
  const segments: HighlightSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), match: false });
    }
    segments.push({ text: match[0], match: true });
    lastIndex = match.index + match[0].length;
    if (match[0].length === 0) break;
  }

  if (segments.length === 0) return [{ text, match: false }];
  if (lastIndex < text.length) segments.push({ text: text.slice(lastIndex), match: false });
  return segments;
}

/**
 * Fold an incoming message into a thread: replace in place by id, or append.
 *
 * This is what keeps a socket update from creating a second copy of a message
 * the screen already holds (the dedup rule the audit flagged), and what makes an
 * edit, a reaction or a tombstone land on the *existing* bubble rather than a new
 * one. Order is preserved deliberately — a refetch re-sorts.
 */
export function upsertMessage(
  thread: readonly ThreadMessage[],
  incoming: ThreadMessage,
): ThreadMessage[] {
  const index = thread.findIndex((message) => message.id === incoming.id);
  if (index === -1) return [...thread, incoming];
  const next = [...thread];
  next[index] = incoming;
  return next;
}

/** Replace just one message's reaction list, leaving everything else untouched. */
export function withReactions(
  message: ThreadMessage,
  reactions: readonly MessageReaction[],
): ThreadMessage {
  return { ...message, reactions: [...reactions] };
}

/**
 * The newest `limit` messages — used by "scroll to latest" and by the "N new
 * messages" jump, which needs the tail without a refetch. A non-positive limit
 * yields an empty slice rather than a surprising whole-thread copy.
 */
export function newestSlice(
  thread: readonly ThreadMessage[],
  limit: number,
): ThreadMessage[] {
  if (limit <= 0) return [];
  return thread.slice(Math.max(0, thread.length - limit));
}

