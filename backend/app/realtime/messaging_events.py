"""Publish messaging realtime events.

**This module never touches the database.** It takes values the messaging
service already derived from a *committed* transaction and stamps them onto the
Phase 1 envelope. That separation is the whole point: the service decides who may
hear about what, and this only encodes the decision.

Two invariants are enforced here rather than trusted:

**Publish after commit, never before.** Every entry point is called from the
service *after* ``session.commit()`` has returned, and the docstrings say so. An
event published before the commit would tell a recipient about a message that a
rollback then erased — the one failure a realtime layer can cause that no amount
of client-side reconciliation repairs.

**A delivery failure is never a request failure.** The message is already
committed and REST already answered. Losing realtime degrades the product; failing
the request would also lose the message from the sender's point of view, so every
publish path is wrapped and logged with a class name only.
"""

from __future__ import annotations

from app.core.logging import get_logger
from app.realtime.events import EventType, RealtimeEvent
from app.realtime.runtime import get_runtime

logger = get_logger("mahaa.realtime.messaging")


def _publish(event: RealtimeEvent) -> None:
    """Hand one event to the runtime bus, swallowing delivery failures.

    There is no runtime when realtime failed to boot, which is a supported state
    — the service is then process-local and simply has nowhere to send. Returning
    quietly is correct: the caller already committed.

    ``publish_nowait`` is used rather than awaiting because the messaging
    service is synchronous. It hands the publish to the event loop and returns,
    so a slow or unreachable Redis cannot add its latency to a request whose
    database work already succeeded.
    """
    runtime = get_runtime()
    if runtime is None:
        return
    try:
        runtime.publish_nowait(event)
    except Exception as exc:  # noqa: BLE001 - never fail a committed request
        # Class name only. Nothing about the message, the conversation or the
        # infrastructure belongs in a log line.
        logger.warning(
            "realtime messaging publish failed",
            extra={"event_type": event.event_type, "reason": type(exc).__name__},
        )


def message_created(
    *,
    recipient_user_id: str,
    message_id: str,
    conversation_id: str,
    sender_user_id: str,
    created_at: str,
    body: str | None,
    client_message_id: str | None,
) -> None:
    """Announce a stored message to its recipient.

    Call this **after** ``session.commit()``.

    The payload deliberately carries no email, no profile fields and no
    notification id. It carries exactly what a client needs to place the message
    in the thread it already has: the server ids and the body it will render.
    ``recipient_user_id`` was derived from the conversation's membership by the
    service, never from the request.
    """
    _publish(
        RealtimeEvent(
            event_type=EventType.MESSAGE_CREATED,
            recipient_user_id=recipient_user_id,
            payload={
                "message_id": message_id,
                "conversation_id": conversation_id,
                "sender_user_id": sender_user_id,
                "created_at": created_at,
                "body": body,
                "client_message_id": client_message_id,
            },
        )
    )


def conversation_read(
    *,
    recipient_user_id: str,
    conversation_id: str,
    reader_user_id: str,
    last_read_message_id: str | None,
    read_at: str,
) -> None:
    """Announce that one participant has advanced their read pointer.

    Call this **after** ``session.commit()``.

    ``reader_user_id`` is the authenticated caller, not anything the client sent.
    It is safe to publish: the sender is already a member of this conversation,
    which is exactly the audience a read receipt is for.
    """
    _publish(
        RealtimeEvent(
            event_type=EventType.CONVERSATION_READ,
            recipient_user_id=recipient_user_id,
            payload={
                "conversation_id": conversation_id,
                "reader_user_id": reader_user_id,
                "last_read_message_id": last_read_message_id,
                "read_at": read_at,
            },
        )
    )


def message_updated(
    *,
    recipient_user_id: str,
    message_id: str,
    conversation_id: str,
    sender_user_id: str,
    edited_at: str,
    body: str,
) -> None:
    """Announce that a stored message was edited, to the **other** member.

    Call this **after** ``session.commit()``.

    The payload mirrors :func:`message_created` minus the fields an edit cannot
    change, so a client can share one "replace this bubble" code path between
    the two events. ``recipient_user_id`` is derived from the conversation's
    membership by the service, never from the request — and it is deliberately
    *not* the editor, whose own device already holds the canonical message the
    REST response returned.
    """
    _publish(
        RealtimeEvent(
            event_type=EventType.MESSAGE_UPDATED,
            recipient_user_id=recipient_user_id,
            payload={
                "message_id": message_id,
                "conversation_id": conversation_id,
                "sender_user_id": sender_user_id,
                "edited_at": edited_at,
                "body": body,
            },
        )
    )


def message_deleted(
    *,
    recipient_user_id: str,
    message_id: str,
    conversation_id: str,
    deleted_at: str,
) -> None:
    """Announce a soft delete to the **other** member. Call after ``commit``.

    The payload carries no body: a tombstone reveals neither the text nor the
    attachment, so there is nothing to send. ``deleted_at`` is the server's stamp,
    the same field REST returns, so one "replace this bubble with a tombstone" code
    path serves both transports.
    """
    _publish(
        RealtimeEvent(
            event_type=EventType.MESSAGE_DELETED,
            recipient_user_id=recipient_user_id,
            payload={
                "message_id": message_id,
                "conversation_id": conversation_id,
                "deleted_at": deleted_at,
            },
        )
    )


def message_reaction(
    *,
    recipient_user_id: str,
    message_id: str,
    conversation_id: str,
    emoji: str,
    reactor_user_id: str,
    added: bool,
) -> None:
    """Announce a reaction change to the **other** member. Call after ``commit``.

    ``added`` distinguishes the two event types in one function, mirroring how
    ``call.ended`` carries every terminal outcome in one type — but here the two
    really are different events, so the type differs and only ``added`` is a
    parameter. ``reactor_user_id`` is the authenticated caller, already a member,
    so naming them leaks nothing the recipient could not read over REST.
    """
    _publish(
        RealtimeEvent(
            event_type=(
                EventType.MESSAGE_REACTION_ADDED
                if added
                else EventType.MESSAGE_REACTION_REMOVED
            ),
            recipient_user_id=recipient_user_id,
            payload={
                "message_id": message_id,
                "conversation_id": conversation_id,
                "emoji": emoji,
                "reactor_user_id": reactor_user_id,
            },
        )
    )


def message_pin(
    *,
    recipient_user_id: str,
    message_id: str,
    conversation_id: str,
    pinned_by_user_id: str,
    pinned_at: str,
    pinned: bool,
) -> None:
    """Announce a pin or unpin to the **other** member. Call after ``commit``.

    ``pinned=False`` is the unpin event. ``pinned_at`` is the server's stamp; the
    client uses it to order and to label "Pinned by …".
    """
    _publish(
        RealtimeEvent(
            event_type=(
                EventType.MESSAGE_PINNED if pinned else EventType.MESSAGE_UNPINNED
            ),
            recipient_user_id=recipient_user_id,
            payload={
                "message_id": message_id,
                "conversation_id": conversation_id,
                "pinned_by_user_id": pinned_by_user_id,
                "pinned_at": pinned_at,
            },
        )
    )


def message_forwarded(
    *,
    recipient_user_id: str,
    message_id: str,
    conversation_id: str,
    sender_user_id: str,
    created_at: str,
    body: str | None,
) -> None:
    """Announce a forwarded copy to the **target** conversation's members.

    Call after ``commit``. The payload mirrors :func:`message_created` (the copy
    *is* a new message in that thread), and the recipient answers it the same way —
    a cached-append or a targeted refetch — because the honest flag that it is a
    forward ("Forwarded" label, original sender) comes from REST. The **source**
    conversation is never told: forwarding a message out of a thread is not an
    event in that thread.
    """
    _publish(
        RealtimeEvent(
            event_type=EventType.MESSAGE_FORWARDED,
            recipient_user_id=recipient_user_id,
            payload={
                "message_id": message_id,
                "conversation_id": conversation_id,
                "sender_user_id": sender_user_id,
                "created_at": created_at,
                "body": body,
                "forwarded": True,
            },
        )
    )


# --- Phase 38E: group conversations ------------------------------------------


def conversation_updated(
    *,
    recipient_user_id: str,
    conversation_id: str,
    title: str | None,
    description: str | None,
    has_image: bool,
    actor_user_id: str,
) -> None:
    """Announce a change to a group's information. Call after ``commit``.

    The payload carries the new name/description and whether the group has an
    avatar, so a client can update a cached row immediately; the authoritative
    member list and the resolved avatar URL still come from REST. The recipient
    is a member, derived by the service from membership — never the request.
    """
    _publish(
        RealtimeEvent(
            event_type=EventType.CONVERSATION_UPDATED,
            recipient_user_id=recipient_user_id,
            payload={
                "conversation_id": conversation_id,
                "title": title,
                "description": description,
                "has_image": has_image,
                "actor_user_id": actor_user_id,
            },
        )
    )


def conversation_member_changed(
    *,
    recipient_user_id: str,
    conversation_id: str,
    member_user_id: str,
    actor_user_id: str,
    added: bool,
) -> None:
    """Announce a membership change to a member of the group. Call after commit.

    ``added`` distinguishes the two event types in one function, mirroring
    ``message_reaction``. ``member_user_id`` is the person added or removed, and
    ``actor_user_id`` is who did it — both already members of, or known to, the
    conversation, so naming them leaks nothing the recipient could not read over
    REST.
    """
    _publish(
        RealtimeEvent(
            event_type=(
                EventType.CONVERSATION_MEMBER_ADDED
                if added
                else EventType.CONVERSATION_MEMBER_REMOVED
            ),
            recipient_user_id=recipient_user_id,
            payload={
                "conversation_id": conversation_id,
                "member_user_id": member_user_id,
                "actor_user_id": actor_user_id,
            },
        )
    )


def conversation_member_role_changed(
    *,
    recipient_user_id: str,
    conversation_id: str,
    member_user_id: str,
    actor_user_id: str,
    role: str,
) -> None:
    _publish(
        RealtimeEvent(
            event_type=EventType.CONVERSATION_MEMBER_ROLE_CHANGED,
            recipient_user_id=recipient_user_id,
            payload={
                "conversation_id": conversation_id,
                "member_user_id": member_user_id,
                "actor_user_id": actor_user_id,
                "role": role,
            },
        )
    )


def conversation_member_left(
    *,
    recipient_user_id: str,
    conversation_id: str,
    member_user_id: str,
) -> None:
    _publish(
        RealtimeEvent(
            event_type=EventType.CONVERSATION_MEMBER_LEFT,
            recipient_user_id=recipient_user_id,
            payload={
                "conversation_id": conversation_id,
                "member_user_id": member_user_id,
            },
        )
    )


def conversation_ownership_transferred(
    *,
    recipient_user_id: str,
    conversation_id: str,
    new_owner_user_id: str,
    previous_owner_user_id: str,
) -> None:
    _publish(
        RealtimeEvent(
            event_type=EventType.CONVERSATION_OWNERSHIP_TRANSFERRED,
            recipient_user_id=recipient_user_id,
            payload={
                "conversation_id": conversation_id,
                "new_owner_user_id": new_owner_user_id,
                "previous_owner_user_id": previous_owner_user_id,
            },
        )
    )


# --- Phase 38G: delivery, typing, presence -----------------------------------


def message_delivered(
    *,
    recipient_user_id: str,
    conversation_id: str,
    message_id: str,
    delivered_to_user_id: str,
    delivered_at: str,
) -> None:
    """Announce that a recipient's client received a message. Call after ``commit``.

    Sent to the **sender** (the service derives them from the message's own
    ``sender_id``): it is the sender's delivery indicator. ``delivered_to_user_id``
    is the member whose client acknowledged — on a group this says *which*
    participant, so the sender never reads one acknowledgement as "everybody".
    """
    _publish(
        RealtimeEvent(
            event_type=EventType.MESSAGE_DELIVERED,
            recipient_user_id=recipient_user_id,
            payload={
                "conversation_id": conversation_id,
                "message_id": message_id,
                "delivered_to_user_id": delivered_to_user_id,
                "delivered_at": delivered_at,
            },
        )
    )


def typing(
    *,
    recipient_user_id: str,
    conversation_id: str,
    typer_user_id: str,
    started: bool,
) -> None:
    """Relay a typing signal to one other member. **Never persisted.**

    Call after a membership check (which the service performs). There is no body
    and no message id: a typing indicator is not content, and giving it an id
    would invite a client to store it. ``started`` selects the two event types.
    """
    _publish(
        RealtimeEvent(
            event_type=(
                EventType.TYPING_STARTED if started else EventType.TYPING_STOPPED
            ),
            recipient_user_id=recipient_user_id,
            payload={
                "conversation_id": conversation_id,
                "typer_user_id": typer_user_id,
            },
        )
    )


def presence_changed(
    *,
    recipient_user_id: str,
    subject_user_id: str,
    online: bool,
    last_seen_at: str | None,
) -> None:
    """Report a member's presence transition to a person entitled to see it.

    Call after the presence store has been updated. The audience is derived by the
    caller (the people who share a conversation with ``subject_user_id``), never a
    broadcast, and the service omits this entirely when the subject's own privacy
    forbids disclosure. ``last_seen_at`` is ``None`` when the subject hides it.
    """
    _publish(
        RealtimeEvent(
            event_type=EventType.PRESENCE_CHANGED,
            recipient_user_id=recipient_user_id,
            payload={
                "user_id": subject_user_id,
                "online": online,
                "last_seen_at": last_seen_at,
            },
        )
    )
