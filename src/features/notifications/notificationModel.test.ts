/**
 * The inbox model's rules, in plain Node.
 *
 * The three cases worth proving are the ones a screen could get subtly wrong:
 * a badge that invents a number, a row that offers an action it cannot perform,
 * and a timestamp that shows garbage for an unusual value.
 */

import { describe, expect, it } from 'vitest';

import {
  BADGE_DISPLAY_CAP,
  actorName,
  badgeAccessibilityLabel,
  badgeLabel,
  formatNotificationTime,
  isAppNotification,
  isUnread,
  notificationAction,
  notificationSubtitle,
  pendingActionableIds,
} from '@/features/notifications/notificationModel';
import type { Notification } from '@/api/notifications';
import type { Connection } from '@/types/onboarding';

const NOW = Date.parse('2026-01-10T12:00:00.000Z');

function row(overrides: Partial<Notification> = {}): Notification {
  return {
    id: 'n1',
    type: 'connection_request',
    actor: { user_id: 'u1', name: 'Aniket', avatar_url: null },
    target_type: 'connection',
    target_id: 'c1',
    title: 'Aniket sent you a connection request.',
    body: null,
    data: { connection_id: 'c1' },
    is_read: false,
    created_at: '2026-01-10T11:45:00.000Z',
    ...overrides,
  };
}

describe('badgeLabel', () => {
  it('draws nothing for zero — a badge saying zero is noise', () => {
    expect(badgeLabel(0)).toBeNull();
  });

  it('draws nothing when the server could not answer', () => {
    // A failed fetch must not leave a stale number on the bell.
    expect(badgeLabel(null)).toBeNull();
    expect(badgeLabel(undefined)).toBeNull();
  });

  it('draws the number up to the cap', () => {
    expect(badgeLabel(1)).toBe('1');
    expect(badgeLabel(9)).toBe('9');
    expect(badgeLabel(BADGE_DISPLAY_CAP)).toBe('9');
  });

  it('collapses anything above the cap rather than widening the header', () => {
    expect(badgeLabel(10)).toBe('9+');
    expect(badgeLabel(1204)).toBe('9+');
  });

  it('never draws a negative count', () => {
    expect(badgeLabel(-3)).toBeNull();
  });
});

describe('badgeAccessibilityLabel', () => {
  it('says there are none when the badge is hidden', () => {
    expect(badgeAccessibilityLabel(0)).toBe('Notifications, none unread');
  });

  it('states the number when one is shown', () => {
    expect(badgeAccessibilityLabel(3)).toBe('Notifications, 3 unread');
  });
});

describe('notificationAction', () => {
  it('offers an action for an incoming connection request with an id', () => {
    const action = notificationAction(row());
    expect(action.kind).toBe('accept');
    expect(action.enabled).toBe(true);
    expect(action.connectionId).toBe('c1');
  });

  it('offers nothing when the notification carries no connection id', () => {
    // No client guess is substituted: nothing to act on is honest, an error is not.
    const action = notificationAction(row({ data: {} }));
    expect(action.kind).toBe('none');
    expect(action.enabled).toBe(false);
    expect(action.connectionId).toBeNull();
  });

  it('offers nothing for an accepted connection — it is already a connection', () => {
    const action = notificationAction(row({ type: 'connection_accepted' }));
    expect(action.kind).toBe('none');
    expect(action.enabled).toBe(false);
  });

  it('offers nothing for a message — it belongs in its own conversation', () => {
    const action = notificationAction(row({ type: 'message' }));
    expect(action.kind).toBe('none');
    expect(action.enabled).toBe(false);
  });

  it('offers nothing for a type this build does not know', () => {
    const action = notificationAction(row({ type: 'something_new' }));
    expect(action.kind).toBe('none');
    expect(action.enabled).toBe(false);
  });

  it('ignores a non-string connection id', () => {
    const action = notificationAction(row({ data: { connection_id: 12 } as never }));
    expect(action.kind).toBe('none');
    expect(action.connectionId).toBeNull();
  });
});

describe('isUnread', () => {
  it('is true only when the server says the row is unread', () => {
    expect(isUnread(row({ is_read: false }))).toBe(true);
    expect(isUnread(row({ is_read: true }))).toBe(false);
  });
});

describe('isAppNotification', () => {
  it('keeps connection events — they are the inbox rows', () => {
    expect(isAppNotification(row({ type: 'connection_request' }))).toBe(true);
    expect(isAppNotification(row({ type: 'connection_accepted' }))).toBe(true);
    expect(isAppNotification(row({ type: 'system' as never }))).toBe(true);
  });

  it('excludes chat messages — they belong to the Messages section', () => {
    expect(isAppNotification(row({ type: 'message' }))).toBe(false);
  });

  it('keeps types this build does not know — nothing unfamiliar is hidden', () => {
    expect(isAppNotification(row({ type: 'something_new' as never }))).toBe(true);
  });
});

describe('formatNotificationTime', () => {
  it('uses the app-wide relative vocabulary', () => {
    expect(formatNotificationTime('2026-01-10T11:59:30.000Z', NOW)).toBe('just now');
    expect(formatNotificationTime('2026-01-10T11:45:00.000Z', NOW)).toBe('15m');
    expect(formatNotificationTime('2026-01-10T09:00:00.000Z', NOW)).toBe('3h');
    expect(formatNotificationTime('2026-01-08T12:00:00.000Z', NOW)).toBe('2d');
  });

  it('renders an unparseable value as nothing, not as Invalid Date', () => {
    expect(formatNotificationTime('not-a-date', NOW)).toBe('');
  });

  it('collapses a future timestamp to just now rather than a negative age', () => {
    expect(formatNotificationTime('2026-01-10T12:30:00.000Z', NOW)).toBe('just now');
  });
});

describe('actorName and notificationSubtitle', () => {
  it('reads the actor name, and nothing when there is no actor', () => {
    expect(actorName(row())).toBe('Aniket');
    expect(actorName(row({ actor: null }))).toBe('');
  });

  it('renders the server body and never composes its own sentence', () => {
    expect(notificationSubtitle(row({ body: 'Said hello' }))).toBe('Said hello');
    expect(notificationSubtitle(row({ body: null }))).toBe('');
  });
});

/** One connection row, from the caller's point of view. */
function connection(id: string, status: Connection['status']): Connection {
  return {
    id,
    status,
    is_outgoing: false,
    user: {
      user_id: 'u1',
      public_id: 'MJ-1',
      username: 'aniket',
      name: 'Aniket',
      role: 'candidate',
      avatar_url: null,
    },
    created_at: '2026-01-10T11:45:00.000Z',
    responded_at: null,
  };
}

describe('a settled request stops being actionable', () => {
  it('offers the action while the connection is still pending', () => {
    const action = notificationAction(row(), [connection('c1', 'pending')]);
    expect(action.kind).toBe('accept');
    expect(action.enabled).toBe(true);
  });

  it('offers nothing once the connection is no longer pending', () => {
    // Accept, decline, cancel and remove all leave the row in the inbox; the
    // buttons must not, or every tap could only earn a 409.
    for (const status of ['accepted', 'declined', 'canceled', 'removed'] as const) {
      const action = notificationAction(row(), [connection('c1', status)]);
      expect(action.kind, status).toBe('none');
      expect(action.enabled, status).toBe(false);
      // The id is still reported: the row is about that connection, it just has
      // nothing left to do about it.
      expect(action.connectionId, status).toBe('c1');
    }
  });

  it('still offers the action when the caller\'s rows are unknown', () => {
    // An unloaded list must not hide a genuinely live request. The server refuses
    // a settled one anyway, so this is the safe direction.
    expect(notificationAction(row(), null).enabled).toBe(true);
    expect(notificationAction(row(), []).enabled).toBe(true);
    expect(notificationAction(row(), [connection('other', 'accepted')]).enabled).toBe(true);
  });
});

describe('pendingActionableIds', () => {
  it('counts only the requests still awaiting the caller', () => {
    const notifications = [
      row({ id: 'n1', data: { connection_id: 'c1' } }),
      row({ id: 'n2', data: { connection_id: 'c2' } }),
      row({ id: 'n3', type: 'connection_accepted', data: { connection_id: 'c3' } }),
      row({ id: 'n4', type: 'message', data: {} }),
    ];
    const ids = pendingActionableIds(notifications, [
      connection('c1', 'pending'),
      connection('c2', 'accepted'),
      connection('c3', 'accepted'),
    ]);
    // n2 is resolved, n3 is not a request and n4 is a chat row.
    expect(ids).toEqual(['n1']);
  });

  it('counts every request while the connection rows have not loaded', () => {
    const notifications = [row({ id: 'n1' }), row({ id: 'n2', data: { connection_id: 'c2' } })];
    expect(pendingActionableIds(notifications, null)).toEqual(['n1', 'n2']);
    expect(pendingActionableIds(notifications, undefined)).toEqual(['n1', 'n2']);
  });
});
