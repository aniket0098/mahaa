/**
 * Conversations API — the "All" tab's inbox, served by the **main** backend.
 *
 * Binds to the `/conversations` router in
 * `backend/app/api/v1/endpoints/messaging.py`. Those seven routes exist, are
 * tested in `backend/tests/test_p5_messaging.py`, and have had no mobile
 * caller until now — this module is the caller §7.3's docstring anticipated
 * ("the thing a Phase 10 mobile module will bind to").
 *
 * Message *requests* live on the other service (`messageRequests.ts`); a
 * conversation is only openable between two connected people, which is the
 * main backend's relationship rule and is not re-implemented here.
 *
 * Two transport rules taken from the server's contract rather than guessed:
 *
 * - **Keyset pagination.** `{items, next_cursor, has_more}` — pass the cursor
 *   back verbatim, and never read a `total`: keyset deliberately does not
 *   compute one.
 * - **Unread counts are the server's.** `unread_count` excludes the caller's
 *   own messages; adding up anything on the client would drift from it.
 */

import { apiClient } from '@/api/client';
import type { UserSummary } from '@/types/onboarding';

/** One photo or video attached to a message — the member-visible metadata. */
export interface MessageAttachment {
  id: string;
  /** A message carries an image or a video; the server enforces both. */
  kind: 'image' | 'video';
  mime_type: string;
  /** Server-derived for images; `null` for video, which is not decoded. */
  width: number | null;
  height: number | null;
  size_bytes: number;
  /** Relative served path — join onto the API base (see `absoluteMediaUri`). */
  served_at: string;
}

/** One grouped reaction on a message — Phase 38D. */
export interface MessageReaction {
  /** One of the fixed, curated set (`REACTION_CHOICES` in the conversation model). */
  emoji: string;
  /** How many members have this reaction on this message. */
  count: number;
  /** True when *the signed-in caller* is one of them — the only chip they may toggle. */
  reacted: boolean;
}

/**
 * The message a reply quotes — Phase 38D.
 *
 * Deliberately flat, not a nested `ThreadMessage`: a nested message would recurse
 * (a reply to a reply) and a preview needs only the sender and a short body. The
 * server truncates `body`; `deleted` says the original is a tombstone, so the
 * client renders "original message unavailable" from a server fact.
 */
export interface ReplyReference {
  message_id: string;
  sender: UserSummary;
  body: string | null;
  has_media: boolean;
  deleted: boolean;
}

/** One message inside a thread, as the member sees it. */
export interface ThreadMessage {
  id: string;
  conversation_id: string;
  sender: UserSummary;
  /**
   * Null for a text-only message, for a photo with no caption, and for a
   * tombstone — distinguish those by `media` and `deleted_at`.
   */
  body: string | null;
  client_message_id: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  /**
   * The attached photo or video, or null for a text-only message. A tombstone
   * reveals neither its text nor its attachment, so `deleted_at` set means
   * this is null too.
   */
  media: MessageAttachment | null;
  /**
   * Phase 38D — the message this one replies to, or null. Optional so a row read
   * from an older cache (or a test fixture) is still a valid `ThreadMessage`; the
   * model treats `undefined` and `null` identically.
   */
  reply_to?: ReplyReference | null;
  /** Phase 38D — grouped reactions, most-reacted first. */
  reactions?: MessageReaction[];
  /** Phase 38D — true when this message was produced by forwarding another. */
  forwarded?: boolean;
}

/** One pinned message — the message plus who pinned it and when (Phase 38D). */
export interface PinnedMessage {
  message: ThreadMessage;
  pinned_by: UserSummary;
  pinned_at: string;
}


export interface Conversation {
  id: string;
  created_by: string;
  created_at: string;
  last_message_at: string | null;
  last_message: ThreadMessage | null;
  members: UserSummary[];
  unread_count: number;
  muted: boolean;
  archived: boolean;
  /** Phase 38E — `direct` or `group`. Optional so an older cache stays valid. */
  kind?: 'direct' | 'group';
  /** Phase 38E — a group's name/description/avatar. `null` on a direct thread. */
  title?: string | null;
  description?: string | null;
  image_url?: string | null;
  /** Phase 38E — the caller's own role, for deciding which controls to offer. */
  my_role?: 'owner' | 'admin' | 'member';
  /** Phase 38G — how many *other* members have delivered the newest message. */
  delivered_count?: number;
  /** Phase 38G — the number of *other* members (the aggregate's denominator). */
  other_member_count?: number;
}

export interface ConversationPage {
  items: Conversation[];
  /** Opaque; pass it back as `cursor`. Null when there is nothing older. */
  next_cursor: string | null;
  has_more: boolean;
}

/**
 * A page of a thread, oldest to newest within the page.
 *
 * Two paging directions, because the client needs both: `cursor` walks backwards
 * through history (loading older messages), and `since` is the polling direction
 * §7.2 describes (new messages after a known one). With neither, the most recent
 * page — what a thread shows when it is opened.
 */
export interface MessagePage {
  items: ThreadMessage[];
  next_cursor: string | null;
  has_more: boolean;
}

/**
 * One page of the caller's conversations, newest activity first.
 *
 * The page size matches the server's default (50) rather than asking for
 * more: an inbox list is read top-down, and a second page is requested only
 * when the caller scrolls to it.
 */
export function listConversations(
  options: { cursor?: string | null; limit?: number } = {},
): Promise<ConversationPage> {
  const params = new URLSearchParams();
  if (options.limit) params.set('limit', String(options.limit));
  if (options.cursor) params.set('cursor', options.cursor);
  const query = params.toString();
  return apiClient.get<ConversationPage>(`/conversations${query ? `?${query}` : ''}`);
}

/**
 * Open a thread with `userId`, or hand back the one that already exists.
 *
 * The server refuses with **403** when the two are not connected — or when the
 * other person has turned messages off, indistinguishable on purpose, so a
 * sender cannot discover a private setting by trying. A repeat of an existing
 * thread answers 200 with the same record rather than 201, because the thread
 * was not "created". `userId` is the **internal** user id from a lookup result.
 */
export function openConversation(userId: string): Promise<Conversation> {
  return apiClient.post<Conversation>('/conversations', { body: { user_id: userId } });
}

/** Conversation detail — members and the last message. A non-member gets 404. */
export function fetchConversation(conversationId: string): Promise<Conversation> {
  return apiClient.get<Conversation>(`/conversations/${conversationId}`);
}

export function listMessages(
  conversationId: string,
  options: { cursor?: string | null; since?: string | null; limit?: number } = {},
): Promise<MessagePage> {
  const params = new URLSearchParams();
  if (options.limit) params.set('limit', String(options.limit));
  if (options.cursor) params.set('cursor', options.cursor);
  if (options.since) params.set('since', options.since);
  const query = params.toString();
  return apiClient.get<MessagePage>(
    `/conversations/${conversationId}/messages${query ? `?${query}` : ''}`,
  );
}

/**
 * Store a message with the **authenticated caller** as its sender.
 *
 * The body carries no sender field; `client_message_id` is the idempotency key —
 * re-sending a message with the same one answers 200 with the same record
 * instead of appending a duplicate, which is what makes a tapped-twice send safe.
 *
 * A message carries **text, an attachment, or both**: `body` may be null (a
 * photo with no caption) and `media_id` names an already-uploaded
 * `POST /media` asset owned by the caller. At least one must be present — the
 * server refuses a blank bubble with 422, so `canSend` in the conversation
 * model gates on the same rule before this is ever called.
 */
export function sendMessage(
  conversationId: string,
  body: {
    body?: string | null;
    media_id?: string | null;
    client_message_id?: string | null;
    /** Phase 38D — the message this one answers, or null. Validated server-side. */
    reply_to_message_id?: string | null;
  },
): Promise<ThreadMessage> {
  return apiClient.post<ThreadMessage>(`/conversations/${conversationId}/messages`, { body });
}

/** Move the caller's own read pointer forward — 204, no body. */
export function markConversationRead(conversationId: string, messageId: string): Promise<void> {
  return apiClient.post<void>(`/conversations/${conversationId}/read`, {
    body: { message_id: messageId },
  });
}

/**
 * Soft delete one of the caller's own messages — `DELETE /messages/{id}`, 204.
 *
 * The server's contract is *delete for everyone as a tombstone*: the row keeps
 * its slot and stamps `deleted_at`, so the other participant reads
 * "This message was deleted" in the same position rather than watching the
 * message vanish mid-thread. Only the sender may call this; anybody else gets a
 * 404, which is why the client offers the action on outgoing rows only.
 *
 * There is deliberately no `deleteMessageForMe`: no such endpoint exists, and a
 * control that pretended otherwise would hide a message locally while the other
 * side still had it.
 */
export function deleteMessage(messageId: string): Promise<void> {
  return apiClient.delete<void>(`/messages/${messageId}`);
}

/**
 * Edit the text of one of the caller's own messages — `PATCH /messages/{id}`.
 *
 * The server re-derives author, conversation and `edited_at` from the stored row
 * and the authenticated caller; the request body is exactly `{ body }` and the
 * schema is `extra="forbid"`, so nothing on the client can move the edit stamp
 * or name a different sender. Returns the canonical updated row.
 *
 * A non-author, a non-member, an unknown id and an already-deleted message all
 * answer the same **404** (anti-enumeration, matching `deleteMessage`), so the
 * client cannot tell "not mine" from "not there" — which is the point. Sending
 * identical text is a no-op that returns the row unchanged without moving
 * `edited_at`, so a tapped-twice save is safe.
 */
export function editMessage(
  messageId: string,
  body: { body: string },
): Promise<ThreadMessage> {
  return apiClient.patch<ThreadMessage>(`/messages/${messageId}`, { body });
}

/* ============================================================================
 * Phase 38D — reactions, replies (send-side above), forwarding, pins, search.
 *
 * Every function here is a thin binding to a real route in
 * `backend/app/api/v1/endpoints/messaging.py`. None invents a shape: a reaction
 * write returns the *message* as it now reads (the same `ThreadMessage` REST
 * returns), because the grouped chips and the caller's own `reacted` flag are
 * server-derived and must come back canonical.
 * ======================================================================== */

/**
 * Add the caller's own reaction to a message — `POST /messages/{id}/reactions`.
 *
 * Idempotent server-side: reacting twice with the same emoji is the same row, so
 * a double-tapped chip is safe. Returns the updated message.
 */
export function addReaction(messageId: string, emoji: string): Promise<ThreadMessage> {
  return apiClient.post<ThreadMessage>(`/messages/${messageId}/reactions`, {
    body: { emoji },
  });
}

/**
 * Remove the caller's own reaction — `DELETE /messages/{id}/reactions/{emoji}`.
 *
 * The emoji is URL-encoded into the path, so the delete needs no body. Only the
 * caller's own row is ever removed; the server filters by the authenticated user.
 */
export function removeReaction(messageId: string, emoji: string): Promise<ThreadMessage> {
  return apiClient.delete<ThreadMessage>(
    `/messages/${messageId}/reactions/${encodeURIComponent(emoji)}`,
  );
}

/** The conversation's pinned messages, newest first — `GET /conversations/{id}/pins`. */
export function listPinned(conversationId: string): Promise<PinnedMessage[]> {
  return apiClient.get<PinnedMessage[]>(`/conversations/${conversationId}/pins`);
}

/** Pin a live message — `POST /conversations/{id}/pins`, 204. Idempotent. */
export function pinMessage(conversationId: string, messageId: string): Promise<void> {
  return apiClient.post<void>(`/conversations/${conversationId}/pins`, {
    body: { message_id: messageId },
  });
}

/** Unpin — `DELETE /conversations/{id}/pins/{message_id}`, 204. Idempotent. */
export function unpinMessage(conversationId: string, messageId: string): Promise<void> {
  return apiClient.delete<void>(
    `/conversations/${conversationId}/pins/${encodeURIComponent(messageId)}`,
  );
}

/**
 * Forward a message into `targetConversationId` — `POST /messages/{id}/forward`.
 *
 * The server proves the caller is a member of **both** the source and the target
 * conversation, copies the source content, and records the origin so the reader
 * sees an honest "Forwarded" label. Returns the new message in the target thread.
 */
export function forwardMessage(
  messageId: string,
  targetConversationId: string,
): Promise<ThreadMessage> {
  return apiClient.post<ThreadMessage>(`/messages/${messageId}/forward`, {
    body: { conversation_id: targetConversationId },
  });
}

/**
 * Search this conversation's messages — `GET /conversations/{id}/search?q=`.
 *
 * **Server-side**: the thread can be far longer than any page the client holds,
 * so a local filter would miss most of it. Results are newest-match-first and
 * `cursor` walks backwards, the same keyset contract as `listMessages`.
 */
export function searchMessages(
  conversationId: string,
  query: string,
  options: { cursor?: string | null; limit?: number } = {},
): Promise<MessagePage> {
  const params = new URLSearchParams();
  params.set('q', query);
  if (options.limit) params.set('limit', String(options.limit));
  if (options.cursor) params.set('cursor', options.cursor);
  return apiClient.get<MessagePage>(
    `/conversations/${conversationId}/search?${params.toString()}`,
  );
}

/* ============================================================================
 * Phase 38E — groups, and 38G — delivery/typing.
 *
 * Every function binds to a real route in
 * `backend/app/api/v1/endpoints/messaging.py`. The actor is always the JWT
 * subject: no body here carries "who is acting", only the ids the server
 * resolves and authorises.
 * ======================================================================== */

/** One member of a conversation, with the server-authoritative role (38E). */
export interface ConversationMember {
  user: UserSummary;
  /** `owner` | `admin` | `member` — the client only renders controls from it. */
  role: 'owner' | 'admin' | 'member';
  joined_at: string;
  /**
   * Server-derived presence (38G). `null` means the member's own privacy hides
   * it — deliberately not `false`, so a hidden person is never shown as offline.
   */
  online: boolean | null;
  last_seen_at: string | null;
}

export interface ConversationMembersResponse {
  items: ConversationMember[];
}

/** One membership-history row for a group (38E). */
export interface MemberEvent {
  id: string;
  kind: 'added' | 'removed' | 'left' | 'role_changed';
  actor: UserSummary | null;
  subject: UserSummary | null;
  role: string | null;
  created_at: string;
}

export interface GroupCreateBody {
  title: string;
  description?: string | null;
  /** An already-uploaded image asset the caller owns. */
  image_media_id?: string | null;
  /** The other initial members. The creator is added implicitly as owner. */
  member_ids: string[];
}

export interface GroupUpdateBody {
  title?: string;
  description?: string | null;
  image_media_id?: string | null;
  clear_image?: boolean;
}

/** Create a group with the caller as its owner — `POST /groups`. 201. */
export function createGroup(body: GroupCreateBody): Promise<Conversation> {
  return apiClient.post<Conversation>('/groups', { body });
}

/** The member list with roles and presence — `GET /conversations/{id}/members`. */
export function listConversationMembers(
  conversationId: string,
): Promise<ConversationMembersResponse> {
  return apiClient.get<ConversationMembersResponse>(
    `/conversations/${conversationId}/members`,
  );
}

/** The append-only membership log — `GET /conversations/{id}/history`. */
export function listMemberHistory(conversationId: string): Promise<MemberEvent[]> {
  return apiClient.get<MemberEvent[]>(`/conversations/${conversationId}/history`);
}

/** Add people to a group — `POST /conversations/{id}/members`. Owner/admin. */
export function addMembers(
  conversationId: string,
  memberIds: string[],
): Promise<ConversationMembersResponse> {
  return apiClient.post<ConversationMembersResponse>(
    `/conversations/${conversationId}/members`,
    { body: { member_ids: memberIds } },
  );
}

/** Remove a member — `DELETE /conversations/{id}/members/{user_id}`. Owner/admin. */
export function removeMember(
  conversationId: string,
  userId: string,
): Promise<ConversationMembersResponse> {
  return apiClient.delete<ConversationMembersResponse>(
    `/conversations/${conversationId}/members/${encodeURIComponent(userId)}`,
  );
}

/** Promote/demote a member — `PATCH /conversations/{id}/members/{user_id}`. Owner only. */
export function setMemberRole(
  conversationId: string,
  userId: string,
  role: 'admin' | 'member',
): Promise<ConversationMembersResponse> {
  return apiClient.patch<ConversationMembersResponse>(
    `/conversations/${conversationId}/members/${encodeURIComponent(userId)}`,
    { body: { role } },
  );
}

/** Transfer ownership — `POST /conversations/{id}/transfer`. Owner only. */
export function transferOwnership(
  conversationId: string,
  userId: string,
): Promise<ConversationMembersResponse> {
  return apiClient.post<ConversationMembersResponse>(
    `/conversations/${conversationId}/transfer`,
    { body: { user_id: userId } },
  );
}

/** Update a group's information — `PATCH /conversations/{id}`. Owner/admin. */
export function updateConversation(
  conversationId: string,
  body: GroupUpdateBody,
): Promise<Conversation> {
  return apiClient.patch<Conversation>(`/conversations/${conversationId}`, { body });
}

/** Leave a group — `POST /conversations/{id}/leave`. 204. */
export function leaveConversation(conversationId: string): Promise<void> {
  return apiClient.post<void>(`/conversations/${conversationId}/leave`);
}

/** Acknowledge delivery of a message — `POST /conversations/{id}/delivered`. 204. */
export function markDelivered(conversationId: string, messageId: string): Promise<void> {
  return apiClient.post<void>(`/conversations/${conversationId}/delivered`, {
    body: { message_id: messageId },
  });
}

/**
 * Signal typing — `POST /conversations/{id}/typing`. 204.
 *
 * Ephemeral: the server relays it to the other members and never stores it. The
 * caller debounces so a keystroke does not become a request.
 */
export function signalTyping(conversationId: string, typing: boolean): Promise<void> {
  return apiClient.post<void>(`/conversations/${conversationId}/typing`, {
    body: { typing },
  });
}
