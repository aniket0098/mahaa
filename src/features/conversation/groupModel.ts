/**
 * The group-conversation model — pure data in, decisions out (Phase 38E/38G).
 *
 * No React, no network, so every rule is testable in plain Node
 * (`groupModel.test.ts`). Four ideas live here:
 *
 *  1. **Roles are the server's, the client only reads them.** Whether a control
 *     is *offered* is a pure function of the caller's own role; every action is
 *     re-checked on the server, so hiding a control is courtesy, not security.
 *  2. **A conversation's display identity.** A group shows its own name; a direct
 *     thread shows the other participant. One function, so a list row and a header
 *     cannot disagree.
 *  3. **Delivery is an aggregate, never a lie.** A group message is delivered
 *     *per participant*, so the label reports "2 of 5", never "everyone read it".
 *  4. **Typing is a name list.** "Alex is typing…" or "Alex and 2 others are
 *     typing…" — derived from who the server said is typing, with no invention.
 */

import type { Conversation } from '@/api/messages';
import type { UserSummary } from '@/types/onboarding';

export type GroupRole = 'owner' | 'admin' | 'member';

/** A human label for a role, used as a badge on the member list. */
export function roleLabel(role: GroupRole): string {
  if (role === 'owner') return 'Owner';
  if (role === 'admin') return 'Admin';
  return 'Member';
}

/** True when the role may add/remove members and change roles. */
export function canManageMembers(role: GroupRole | undefined | null): boolean {
  return role === 'owner' || role === 'admin';
}

/** True when the role may promote/demote and transfer ownership. Owner only. */
export function canChangeRoles(role: GroupRole | undefined | null): boolean {
  return role === 'owner';
}

/** True when the role may edit the group's name/description/avatar. */
export function canEditGroupInfo(role: GroupRole | undefined | null): boolean {
  return role === 'owner' || role === 'admin';
}

/** True when the conversation is a group (the server's `kind`, never inferred). */
export function isGroup(conversation: Pick<Conversation, 'kind'>): boolean {
  return conversation.kind === 'group';
}

/** The caller's own role, defaulting to `member` for an older cached row. */
export function myRole(
  conversation: Pick<Conversation, 'my_role'>,
): GroupRole {
  return conversation.my_role ?? 'member';
}

/** The other participant of a direct thread, or `null` for a group/empty list. */
export function otherParticipant(
  members: readonly UserSummary[],
  selfUserId: string | null,
): UserSummary | null {
  if (members.length === 0) return null;
  if (!selfUserId) return members[0] ?? null;
  return members.find((member) => member.user_id !== selfUserId) ?? members[0] ?? null;
}

/**
 * The title a header or list row shows.
 *
 * A group uses its stored name. A direct thread uses the other participant's
 * name. If neither is available the honest fallback is "Conversation" — never a
 * fabricated name.
 */
export function conversationTitle(
  conversation: Pick<Conversation, 'kind' | 'title' | 'members'>,
  selfUserId: string | null,
): string {
  if (conversation.kind === 'group') {
    const title = conversation.title?.trim();
    if (title) return title;
    return 'Group';
  }
  const other = otherParticipant(conversation.members, selfUserId);
  return other?.name ?? 'Conversation';
}

/** "5 members" / "2 members" — the count phrase the group header shows. */
export function memberCountLabel(count: number): string {
  return count === 1 ? '1 member' : `${count} members`;
}

/**
 * The delivery indicator for the caller's newest outgoing message.
 *
 * `deliveredCount` is how many *other* members have acknowledged, and
 * `otherMemberCount` is the denominator. A direct thread reads "Delivered";
 * a group reads "Delivered to 2 of 5" — never "read by all", because a delivery
 * is not a read and one acknowledgement is not everyone.
 */
export function deliveryLabel(
  deliveredCount: number,
  otherMemberCount: number,
): string {
  if (deliveredCount <= 0) return 'Sent';
  if (otherMemberCount <= 1) return 'Delivered';
  return `Delivered to ${Math.min(deliveredCount, otherMemberCount)} of ${otherMemberCount}`;
}

/**
 * The typing line, or `null` when nobody is typing.
 *
 * Direct: "Alex is typing…". Group with one typer: "Alex is typing…". Group with
 * more: "Alex and 2 others are typing…". The count is the number of *additional*
 * typers, so "Alex and 2 others" means three people.
 */
export function typingLabel(
  typerNames: readonly string[],
  isGroupConversation: boolean,
): string | null {
  const names = typerNames.filter((name) => name.trim().length > 0);
  if (names.length === 0) return null;
  if (!isGroupConversation || names.length === 1) {
    return `${names[0]} is typing…`;
  }
  const others = names.length - 1;
  return `${names[0]} and ${others} ${others === 1 ? 'other' : 'others'} are typing…`;
}
