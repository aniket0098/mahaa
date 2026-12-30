"""The ``/conversations`` and ``/messages`` router — §7.3's seven endpoints.

**Every endpoint here is Proposed in the specification, and none of them has a
mobile caller.** §7.1 records that the app has no ``src/api/messages.ts`` or
``conversations.ts``, and that both messages screens are `StageScreen` notices
("Stage 8 — messaging"). So unlike Phases 2–4, this contract comes from the
specification alone and is not a mirror of any TypeScript type. These shapes are
what a Phase 10 mobile module will bind to.

**REST, deliberately.** §7.2 rejects WebSocket for V1 on three grounds — the
client has no socket capability at all, Render's free plan spins down when idle so
a long-lived socket is both a keep-warm and the first thing dropped, and LiveKit
already owns the realtime path that genuinely needs it. Nothing in this file knows
how delivery happens; ``?since=`` is the documented poll, and the message model is
plain rows with a monotonic id so a socket or SSE layer can be added in front
later without touching the schema.

**Two 201/200 pairs, both for the same reason.** A resource that already exists is
not "created", so a repeat answers 200 with the same record: opening a conversation
one already has, and re-sending a message with the same ``client_message_id``.
Reporting 201 would tell the client it made something new.

**No role restriction.** ``CurrentUser``, not ``CandidateUser``. Messaging is not a
candidate-record feature — an employer answering a candidate is the point — and §7
never scopes it to a role.
"""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, Response, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.messaging import (
    ConversationCreate,
    ConversationMembersResponse,
    ConversationPage,
    ConversationRead,
    ForwardRequest,
    GroupCreate,
    GroupUpdate,
    MarkDeliveredRequest,
    MarkReadRequest,
    MemberEventRead,
    MemberRoleUpdate,
    MembersAdd,
    MessageCreate,
    MessagePage,
    MessageRead,
    MessageUpdate,
    OwnershipTransferRequest,
    PinRequest,
    PinnedMessageRead,
    ReactionCreate,
    TypingSignalRequest,
)
from app.services import messaging as svc
from app.services.messaging import (
    CONVERSATION_PAGE_DEFAULT,
    CONVERSATION_PAGE_MAX,
    MESSAGE_PAGE_DEFAULT,
    MESSAGE_PAGE_MAX,
)

router = APIRouter(tags=["messaging"])

#: One bound pair of query parameters for both paged endpoints. Declared once so
#: the two cannot drift, exactly as `schemas.common.page_params` does for the offset
#: pages — except these are keyset, so there is no `offset`, and no `total`, which
#: keyset deliberately does not compute.
#:
#: The bounds live inside `Query` and the **defaults live in the signatures**,
#: which is the only arrangement FastAPI accepts: setting a default inside
#: `Annotated` is an assertion error, and leaving it out of both is a required
#: parameter. Splitting it this way is not a preference, it is the API contract.
ConversationLimit = Annotated[int, Query(ge=1, le=CONVERSATION_PAGE_MAX)]
MessageLimit = Annotated[int, Query(ge=1, le=MESSAGE_PAGE_MAX)]
Cursor = Annotated[str | None, Query(description="Opaque cursor from a previous page.")]
Since = Annotated[
    uuid.UUID | None,
    Query(description="Return messages after this one. Polling (§7.2)."),
]
@router.get(
    "/conversations",
    response_model=ConversationPage,
    summary="My conversations, newest activity first",
)
def list_conversations(
    current_user: CurrentUser,
    session: DbSession,
    limit: ConversationLimit = CONVERSATION_PAGE_DEFAULT,
    cursor: Cursor = None,
) -> ConversationPage:
    """Every conversation the caller is a member of, with unread counts.

    Membership is the only filter, so there is no way to ask for somebody else's
    list — the query joins the caller's own membership row, so a conversation the
    caller is not in cannot be returned even by accident.
    """

    return svc.list_for(session, current_user, limit, cursor)


@router.post(
    "/conversations",
    response_model=ConversationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Open or reuse a 1:1 conversation",
)
def open_conversation(
    payload: ConversationCreate,
    response: Response,
    current_user: CurrentUser,
    session: DbSession,
) -> ConversationRead:
    """Open a thread with ``user_id``, or hand back the one that already exists.

    Refused with **403** when the two are not connected, or when the other person
    has turned messages off — one code and one sentence for both, because §7.5
    exists precisely so a sender cannot discover a private setting by trying.
    """

    record, created = svc.create_or_reuse(session, current_user, payload.user_id)
    if not created:
        response.status_code = status.HTTP_200_OK
    return record


@router.get(
    "/conversations/{conversation_id}",
    response_model=ConversationRead,
    summary="Conversation detail",
)
def read_conversation(
    conversation_id: str, current_user: CurrentUser, session: DbSession
) -> ConversationRead:
    """Members and the last message. A non-member gets 404, never 403."""

    return svc.detail(session, current_user, conversation_id)


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=MessagePage,
    summary="A page of messages, oldest to newest",
)
def list_messages(
    conversation_id: str,
    current_user: CurrentUser,
    session: DbSession,
    limit: MessageLimit = MESSAGE_PAGE_DEFAULT,
    cursor: Cursor = None,
    since: Since = None,
) -> MessagePage:
    """Page a thread.

    ``cursor`` walks backwards through history; ``since`` is the polling direction
    §7.2 describes. With neither, the most recent page — what a thread shows when
    it is opened.
    """

    return svc.list_messages(
        session, current_user, conversation_id, limit, cursor, since
    )


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=MessageRead,
    status_code=status.HTTP_201_CREATED,
    summary="Send a message",
)
def send_message(
    conversation_id: str,
    payload: MessageCreate,
    response: Response,
    current_user: CurrentUser,
    session: DbSession,
) -> MessageRead:
    """Store a message with the **authenticated caller** as its sender.

    The body has no sender field and ``extra="forbid"``, so a client cannot name
    somebody else even by accident.
    """

    record, created = svc.send(session, current_user, conversation_id, payload)
    if not created:
        response.status_code = status.HTTP_200_OK
    return record


@router.post(
    "/conversations/{conversation_id}/read",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Mark read up to a message",
)
def mark_read(
    conversation_id: str,
    payload: MarkReadRequest,
    current_user: CurrentUser,
    session: DbSession,
) -> Response:
    """Move the caller's own read pointer forward.

    204: the caller already has the thread open, and its next read of the thread or
    of the list reports the new unread count.
    """

    svc.mark_read(session, current_user, conversation_id, payload.message_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete(
    "/messages/{message_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Soft delete my own message",
)
def delete_message(
    message_id: str, current_user: CurrentUser, session: DbSession
) -> Response:
    """The sender only. The row keeps its slot and reads back as a tombstone."""

    svc.soft_delete(session, current_user, message_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch(
    "/messages/{message_id}",
    response_model=MessageRead,
    summary="Edit my own message",
)
def update_message(
    message_id: str,
    payload: MessageUpdate,
    current_user: CurrentUser,
    session: DbSession,
) -> MessageRead:
    """Rewrite the text of a message the **authenticated caller** authored.

    The body has no author field and ``extra="forbid"``, so a client cannot
    name a different sender or stamp its own ``edited_at`` even by accident.
    A non-author, a non-member and an unknown id all read back as the same 404
    (anti-enumeration, matching ``DELETE /messages/{id}``); a deleted message
    is equally final and answers the same way. Identical text is a no-op that
    returns the stored row without moving ``edited_at``.
    """

    return svc.edit(session, current_user, message_id, payload)


# --- Phase 38D: reactions, pins, forwards, search ----------------------------
#
# Every route here follows the same shape as the seven above: the caller is
# ``CurrentUser`` (identity from the JWT, never the body), membership and
# ownership are proved in the service against stored rows, and a refusal is a
# single indistinguishable 404. None of these carries a user id in its body.


@router.post(
    "/messages/{message_id}/reactions",
    response_model=MessageRead,
    status_code=status.HTTP_200_OK,
    summary="React to a message",
)
def add_reaction(
    message_id: str,
    payload: ReactionCreate,
    current_user: CurrentUser,
    session: DbSession,
) -> MessageRead:
    """Add the caller's own reaction, and return the message as it now reads.

    Idempotent: reacting twice with the same emoji is the same row, so the answer
    is the same 200 with the same reaction. 200 rather than 201 because the
    resource is the *reaction on the message*, and the caller may already have it.
    """

    return svc.add_reaction(session, current_user, message_id, payload.emoji)


@router.delete(
    "/messages/{message_id}/reactions/{emoji}",
    response_model=MessageRead,
    summary="Remove my reaction",
)
def remove_reaction(
    message_id: str,
    emoji: str,
    current_user: CurrentUser,
    session: DbSession,
) -> MessageRead:
    """Remove the caller's own reaction for ``emoji``.

    ``emoji`` is a path segment so the delete needs no body; the client URL-encodes
    it. Only the caller's own row is ever removed — the service filters by the
    authenticated user.
    """

    return svc.remove_reaction(session, current_user, message_id, emoji)


@router.get(
    "/conversations/{conversation_id}/pins",
    response_model=list[PinnedMessageRead],
    summary="Pinned messages in a conversation",
)
def list_pins(
    conversation_id: str, current_user: CurrentUser, session: DbSession
) -> list[PinnedMessageRead]:
    """Members only. Newest pin first, each with its message and who pinned it."""

    return svc.list_pinned(session, current_user, conversation_id)


@router.post(
    "/conversations/{conversation_id}/pins",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Pin a message",
)
def pin_message(
    conversation_id: str,
    payload: PinRequest,
    current_user: CurrentUser,
    session: DbSession,
) -> Response:
    """Pin a live message in this conversation. Idempotent; 204, no body."""

    svc.set_pinned(
        session, current_user, conversation_id, payload.message_id, pinned=True
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete(
    "/conversations/{conversation_id}/pins/{message_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Unpin a message",
)
def unpin_message(
    conversation_id: str,
    message_id: str,
    current_user: CurrentUser,
    session: DbSession,
) -> Response:
    """Unpin. ``message_id`` is a path segment so the delete needs no body.

    The id is parsed as a UUID in the service; a malformed one is the same 404 a
    missing pin produces, so this is not a format oracle.
    """

    pin_id = svc.parse_id(message_id, "message")
    svc.set_pinned(session, current_user, conversation_id, pin_id, pinned=False)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/messages/{message_id}/forward",
    response_model=MessageRead,
    status_code=status.HTTP_201_CREATED,
    summary="Forward a message to another conversation",
)
def forward_message(
    message_id: str,
    payload: ForwardRequest,
    current_user: CurrentUser,
    session: DbSession,
) -> MessageRead:
    """Copy a message into ``payload.conversation_id``, with the caller as sender.

    Both memberships (source and target) are proved in the service. 201: a new
    message really was created in the target thread.
    """

    return svc.forward(session, current_user, message_id, payload)


@router.get(
    "/conversations/{conversation_id}/search",
    response_model=MessagePage,
    summary="Search this conversation's messages",
)
def search_messages(
    conversation_id: str,
    current_user: CurrentUser,
    session: DbSession,
    q: Annotated[str, Query(description="Case-insensitive substring to match.")] = "",
    limit: MessageLimit = MESSAGE_PAGE_DEFAULT,
    cursor: Cursor = None,
) -> MessagePage:
    """Server-side search over message bodies, newest match first.

    Members only. An empty ``q`` is no search (an empty page), not "everything".
    ``cursor`` walks backwards through matches, the same keyset contract as the
    thread endpoint.
    """

    return svc.search_messages(session, current_user, conversation_id, q, limit, cursor)


# --- Phase 38E: groups -------------------------------------------------------
#
# Every route follows the shape above: the caller is ``CurrentUser`` (identity
# from the JWT, never the body), membership and role are proved in the service
# against stored rows, and a refusal is a single indistinguishable 404 for a
# non-member. No body here carries a user id that decides *who acts* — the actor
# is always the token's subject.


@router.post(
    "/groups",
    response_model=ConversationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a group conversation",
)
def create_group(
    payload: GroupCreate, current_user: CurrentUser, session: DbSession
) -> ConversationRead:
    """Create a group with the caller as owner and ``member_ids`` as members.

    The creator is never named in the body; every requested member is proved to be
    a real, connected, non-self account before anything is written. 201 always — a
    group is not identified by its participants, so a POST is a new group.
    """

    return svc.create_group(session, current_user, payload)


@router.get(
    "/conversations/{conversation_id}/members",
    response_model=ConversationMembersResponse,
    summary="A conversation's members and roles",
)
def list_members(
    conversation_id: str, current_user: CurrentUser, session: DbSession
) -> ConversationMembersResponse:
    """Members only. Each row carries the member's role and (privacy-gated) presence."""

    return svc.list_members(session, current_user, conversation_id)


@router.get(
    "/conversations/{conversation_id}/history",
    response_model=list[MemberEventRead],
    summary="A conversation's membership history",
)
def list_member_history(
    conversation_id: str, current_user: CurrentUser, session: DbSession
) -> list[MemberEventRead]:
    """Members only. The append-only log of who was added/removed/promoted."""

    return svc.list_member_events(session, current_user, conversation_id)


@router.post(
    "/conversations/{conversation_id}/members",
    response_model=ConversationMembersResponse,
    summary="Add members to a group",
)
def add_members(
    conversation_id: str,
    payload: MembersAdd,
    current_user: CurrentUser,
    session: DbSession,
) -> ConversationMembersResponse:
    """Owner or admin only. Idempotent for people already in the group."""

    return svc.add_members(session, current_user, conversation_id, payload)


@router.delete(
    "/conversations/{conversation_id}/members/{user_id}",
    response_model=ConversationMembersResponse,
    summary="Remove a member from a group",
)
def remove_member(
    conversation_id: str,
    user_id: str,
    current_user: CurrentUser,
    session: DbSession,
) -> ConversationMembersResponse:
    """Owner or admin only. The owner and peer admins have their own rules."""

    target = svc.parse_id(user_id, "person")
    return svc.remove_member(session, current_user, conversation_id, target)


@router.patch(
    "/conversations/{conversation_id}/members/{user_id}",
    response_model=ConversationMembersResponse,
    summary="Promote or demote a member",
)
def set_member_role(
    conversation_id: str,
    user_id: str,
    payload: MemberRoleUpdate,
    current_user: CurrentUser,
    session: DbSession,
) -> ConversationMembersResponse:
    """Owner only. ``role`` is ``admin`` or ``member``; ownership moves via transfer."""

    target = svc.parse_id(user_id, "person")
    return svc.set_member_role(
        session, current_user, conversation_id, target, payload.role
    )
@router.post(
    "/conversations/{conversation_id}/transfer",
    response_model=ConversationMembersResponse,
    summary="Transfer group ownership",
)
def transfer_ownership(
    conversation_id: str,
    payload: OwnershipTransferRequest,
    current_user: CurrentUser,
    session: DbSession,
) -> ConversationMembersResponse:
    """Owner only. The named member becomes owner; the caller becomes admin."""

    return svc.transfer_ownership(
        session, current_user, conversation_id, payload.user_id
    )


@router.patch(
    "/conversations/{conversation_id}",
    response_model=ConversationRead,
    summary="Update a group's information",
)
def update_group(
    conversation_id: str,
    payload: GroupUpdate,
    current_user: CurrentUser,
    session: DbSession,
) -> ConversationRead:
    """Owner or admin only. Updates name/description/avatar on a group."""

    return svc.update_group(session, current_user, conversation_id, payload)


@router.post(
    "/conversations/{conversation_id}/leave",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Leave a group",
)
def leave_group(
    conversation_id: str, current_user: CurrentUser, session: DbSession
) -> Response:
    """Step out of a group. Hands ownership on if the caller owned it."""

    svc.leave_group(session, current_user, conversation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Phase 38G: delivery, typing ---------------------------------------------


@router.post(
    "/conversations/{conversation_id}/delivered",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Acknowledge delivery of a message",
)
def mark_delivered(
    conversation_id: str,
    payload: MarkDeliveredRequest,
    current_user: CurrentUser,
    session: DbSession,
) -> Response:
    """Advance the caller's delivered pointer. Monotonic; emits one event at most."""

    svc.mark_delivered(session, current_user, conversation_id, payload.message_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/conversations/{conversation_id}/typing",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Signal typing (started/stopped)",
)
def signal_typing(
    conversation_id: str,
    payload: TypingSignalRequest,
    current_user: CurrentUser,
    session: DbSession,
) -> Response:
    """Relay an ephemeral typing signal to the other members. Never persisted."""

    svc.relay_typing(session, current_user, conversation_id, payload.typing)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
