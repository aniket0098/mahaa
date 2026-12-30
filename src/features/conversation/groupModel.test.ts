import { describe, expect, it } from 'vitest';

import type { Conversation } from '@/api/messages';
import type { UserSummary } from '@/types/onboarding';

import {
  canChangeRoles,
  canEditGroupInfo,
  canManageMembers,
  conversationTitle,
  deliveryLabel,
  isGroup,
  memberCountLabel,
  myRole,
  otherParticipant,
  roleLabel,
  typingLabel,
} from './groupModel';

function user(id: string, name: string): UserSummary {
  return {
    user_id: id,
    public_id: id.toUpperCase(),
    username: id,
    name,
    role: 'candidate',
    avatar_url: null,
  } as UserSummary;
}

const A = user('a', 'Alex');
const B = user('b', 'Bhavna');
const C = user('c', 'Chen');

describe('role helpers', () => {
  it('labels each role', () => {
    expect(roleLabel('owner')).toBe('Owner');
    expect(roleLabel('admin')).toBe('Admin');
    expect(roleLabel('member')).toBe('Member');
  });

  it('lets owner and admin manage members, but not a plain member', () => {
    expect(canManageMembers('owner')).toBe(true);
    expect(canManageMembers('admin')).toBe(true);
    expect(canManageMembers('member')).toBe(false);
    expect(canManageMembers(undefined)).toBe(false);
    expect(canManageMembers(null)).toBe(false);
  });

  it('lets only the owner change roles', () => {
    expect(canChangeRoles('owner')).toBe(true);
    expect(canChangeRoles('admin')).toBe(false);
    expect(canChangeRoles('member')).toBe(false);
  });

  it('lets owner and admin edit group information', () => {
    expect(canEditGroupInfo('owner')).toBe(true);
    expect(canEditGroupInfo('admin')).toBe(true);
    expect(canEditGroupInfo('member')).toBe(false);
  });

  it('defaults the caller role to member for an older row', () => {
    expect(myRole({})).toBe('member');
    expect(myRole({ my_role: 'admin' })).toBe('admin');
  });
});

describe('identity', () => {
  it('recognises a group by the server kind, not by a missing name', () => {
    expect(isGroup({ kind: 'group' })).toBe(true);
    expect(isGroup({ kind: 'direct' })).toBe(false);
    expect(isGroup({})).toBe(false);
  });

  it('finds the other participant of a direct thread', () => {
    expect(otherParticipant([A, B], 'a')?.user_id).toBe('b');
    expect(otherParticipant([A, B], 'b')?.user_id).toBe('a');
    expect(otherParticipant([], 'a')).toBeNull();
  });

  it('shows a group name, or the other person for a direct thread', () => {
    const group: Pick<Conversation, 'kind' | 'title' | 'members'> = {
      kind: 'group',
      title: 'Project X',
      members: [A, B, C],
    };
    expect(conversationTitle(group, 'a')).toBe('Project X');

    const direct: Pick<Conversation, 'kind' | 'title' | 'members'> = {
      kind: 'direct',
      title: null,
      members: [A, B],
    };
    expect(conversationTitle(direct, 'a')).toBe('Bhavna');
  });

  it('falls back honestly rather than inventing a name', () => {
    expect(
      conversationTitle({ kind: 'group', title: '   ', members: [] }, 'a'),
    ).toBe('Group');
    expect(
      conversationTitle({ kind: 'direct', title: null, members: [] }, 'a'),
    ).toBe('Conversation');
  });

  it('pluralises the member count', () => {
    expect(memberCountLabel(1)).toBe('1 member');
    expect(memberCountLabel(5)).toBe('5 members');
  });
});

describe('delivery', () => {
  it('reports sent until somebody acknowledges', () => {
    expect(deliveryLabel(0, 1)).toBe('Sent');
  });

  it('reports delivered for a direct thread', () => {
    expect(deliveryLabel(1, 1)).toBe('Delivered');
  });

  it('reports an honest group aggregate, never "everyone"', () => {
    expect(deliveryLabel(2, 5)).toBe('Delivered to 2 of 5');
    // A defensive clamp: a stale count can never exceed the denominator.
    expect(deliveryLabel(9, 5)).toBe('Delivered to 5 of 5');
  });
});

describe('typing', () => {
  it('is silent when nobody is typing', () => {
    expect(typingLabel([], true)).toBeNull();
    expect(typingLabel(['   '], true)).toBeNull();
  });

  it('names a single typer in a direct thread', () => {
    expect(typingLabel(['Alex'], false)).toBe('Alex is typing…');
  });

  it('names a single typer in a group too', () => {
    expect(typingLabel(['Alex'], true)).toBe('Alex is typing…');
  });

  it('aggregates multiple typers in a group', () => {
    expect(typingLabel(['Alex', 'Bhavna'], true)).toBe('Alex and 1 other are typing…');
    expect(typingLabel(['Alex', 'Bhavna', 'Chen'], true)).toBe(
      'Alex and 2 others are typing…',
    );
  });
});
