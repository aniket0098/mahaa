"""The messaging domain: conversations, membership, messages, read state.

Every rule that decides *who may do what* lives here rather than in the route, so
the seven endpoints cannot drift apart and each rule is testable without HTTP.

**Membership is the only authority on an existing conversation.** §7.4 and §16
both say a non-member gets **404**, never 403 — the same anti-enumeration rule
Phase 4 applied to connections. A 403 on somebody else's thread would confirm it
exists; 404 gives one indistinguishable answer for "no such id", "not yours" and
"not your side of it". ``_find_member`` is the single door, and the membership
filter is part of the lookup rather than a check performed afterwards, so there is
no window in which another account's conversation has been loaded.

**The relationship requirement is checked once, at creation.** §22.1 is explicit
that Phase 5 "depends on Phase 4 — messaging between strangers needs a
relationship rule", so a conversation can only be opened between two people with
an **accepted** connection. It is not re-checked on every send: §7.4's
authorisation rule for an existing conversation is membership, and re-checking
would mean a removed connection silently blocked the reading of history the
platform is keeping. That trade is a genuine gap in the specification, not an
oversight here — see the phase report.

**One 403 covers both "not connected" and "messages disabled".** §7.5 requires a
``POST /conversations`` against someone who disabled messages to be refused
*before* the row is created, "otherwise the sender learns the setting by trial".
Two different codes or two different sentences would defeat exactly that, so both
refusals return one indistinguishable 403.

**The transport is REST and the model does not bake in polling.** §7.2's whole
reasoning for REST over WebSocket is that the *message model* must stay
transport-agnostic — a monotonic ``id`` and ``created_at`` that a WebSocket or SSE
layer can be added in front of later without a schema change. Nothing here knows
how delivery happens; ``?since=`` is the polling affordance §7.2 names, and it is
the same rows a socket would push.
"""

from __future__ import annotations

import base64
import binascii
import uuid
from datetime import UTC, datetime

from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ApiError, ErrorCode, error_detail
from app.models import (
    Connection,
    Conversation,
    ConversationMember,
    ConversationMemberEvent,
    MediaAsset,
    Message,
    MessageReaction,
    PinnedMessage,
    ProfilePrivacy,
    User,
)
from app.models.enums import ConnectionStatus, ConversationKind, ConversationRole, MediaKind
from app.realtime import messaging_events
from app.realtime import notification_events
from app.schemas.media import MediaRead
from app.schemas.messaging import (
    ALLOWED_REACTIONS,
    REPLY_PREVIEW_MAX,
    ConversationMemberRead,
    ConversationMembersResponse,
    ConversationPage,
    ConversationRead,
    ForwardRequest,
    GroupCreate,
    GroupUpdate,
    MemberEventRead,
    MembersAdd,
    MessageAttachment,
    MessageCreate,
    MessagePage,
    MessageRead,
    MessageUpdate,
    PinnedMessageRead,
    ReactionSummary,
    ReplyReference,
)
from app.schemas.users import UserSummary
from app.services.media import avatar_url_for
from app.services.ownership import parse_id

#: How many messages a page may hold. The same ceiling the profile sections use
#: (`schemas.common.MAX_PAGE_LIMIT`), kept as one number per domain rather than
#: imported, because the two limits are unrelated decisions that happen to agree.
MESSAGE_PAGE_MAX = 100
MESSAGE_PAGE_DEFAULT = 50

#: Same ceiling for the conversation list. A student does not have thousands of
#: conversations, and an unbounded page is a way to be handed the whole table.
CONVERSATION_PAGE_MAX = 100
CONVERSATION_PAGE_DEFAULT = 50

#: Sentinel for "the caller did not supply this batch value". Distinguishes "not
#: computed yet, compute it here" from a genuine ``None``/``[]`` supplied by a
#: paged reader that has already batched the lookup. Never leaves this module.
_UNSET = object()


# Chat messages deliberately produce no notification: a message belongs to the
# conversation it was sent in, whose single Messages-section row carries the
# sender's identity, the latest preview and the server's `unread_count`. It is
# not an event in the Notifications inbox, which is reserved for connection
# requests and other account events (§13).
# --- errors ------------------------------------------------------------------
#
# One message per outcome. Anything a caller could not already know stays out of
# them: a 404 never says "not yours" and a 403 never says why.


def _conversation_not_found() -> ApiError:
    return ApiError(
        status_code=404,
        code=ErrorCode.NOT_FOUND,
        message="That conversation was not found.",
    )


def _message_not_found() -> ApiError:
    return ApiError(
        status_code=404,
        code=ErrorCode.NOT_FOUND,
        message="That message was not found.",
    )


def _cannot_start_conversation() -> ApiError:
    """Deliberately says neither "you are not connected" nor "they disabled it".

    §7.5 exists precisely so a sender cannot learn the other person's
    ``allow_messages`` by trial. Two failures, one sentence, one code.
    """

    return ApiError(
        status_code=403,
        code=ErrorCode.FORBIDDEN,
        message="You cannot start a conversation with this person.",
    )


def _self_conversation() -> ApiError:
    return ApiError(
        status_code=422,
        code=ErrorCode.VALIDATION_ERROR,
        message="You cannot start a conversation with yourself.",
        details=[
            error_detail(
                "body.user_id",
                "Choose someone other than yourself.",
                "value_error",
            )
        ],
    )


def _no_such_user() -> ApiError:
    return ApiError(
        status_code=404,
        code=ErrorCode.NOT_FOUND,
        message="We could not find that person.",
    )


def _bad_cursor() -> ApiError:
    """A cursor the server did not mint is a bad request, not an empty page.

    Answering an empty page would let a client loop forever believing it had
    reached the end when it had in fact sent nonsense.
    """

    return ApiError(
        status_code=422,
        code=ErrorCode.VALIDATION_ERROR,
        message="That page cursor is not valid.",
        details=[
            error_detail(
                "query.cursor", "Use a cursor from the API.", "value_error"
            )
        ],
    )


# --- keyset cursors ----------------------------------------------------------
#
# A cursor is base64url of "<iso8601>|<uuid>" for the sort key's boundary row.
# Opaque to the client by construction, so the internal encoding can change
# without a client change — which is the entire reason to bother.


def _now() -> datetime:
    return datetime.now(UTC)


def encode_cursor(sort_at: datetime | None, row_id: uuid.UUID) -> str:
    """Encode a sort-key boundary. ``sort_at`` may be None.

    ``conversations.last_message_at`` is nullable — a conversation with no messages
    yet has no activity — so the codec has to carry "null" as a real value rather
    than refusing it. An empty ISO field is that encoding.
    """

    stamp = sort_at.isoformat() if sort_at is not None else ""
    raw = f"{stamp}|{row_id}".encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def decode_cursor(cursor: str | None) -> tuple[datetime | None, uuid.UUID] | None:
    """Decode a cursor, or ``None`` for "no cursor".

    An **empty** cursor counts as absent rather than as invalid. A query string is
    built by string concatenation in plenty of clients, and ``?cursor=`` is what
    that produces when the value is empty. Treating it as a bad request would fail
    a caller for sending exactly what "no cursor" means.
    """

    if not cursor or not cursor.strip():
        return None
    try:
        padded = cursor + "=" * (-len(cursor) % 4)
        stamp, row_id = base64.urlsafe_b64decode(padded).decode().split("|")
        created_at = datetime.fromisoformat(stamp) if stamp else None
        return created_at, uuid.UUID(row_id)
    except (ValueError, TypeError, binascii.Error, UnicodeDecodeError) as exc:
        raise _bad_cursor() from exc


def _direct_key(one: uuid.UUID, two: uuid.UUID) -> str:
    """``min:max`` of the two ids — the pair's identity, independent of who asked."""

    first, second = sorted((str(one), str(two)))
    return f"{first}:{second}"


def _summary(user: User, session: Session) -> UserSummary:
    """The project's minimal user representation. No private fields exist here.

    ``avatar_url`` is resolved through ``media.avatar_url_for``. It used to be a
    permanent ``None`` "until the media phase", so a conversation participant who
    had saved a photo still showed initials in the thread. Same relative path,
    same helper, every other surface.
    """

    return UserSummary(
        user_id=str(user.id),
        public_id=user.public_id,
        username=user.username,
        name=user.name,
        role=user.role.value,
        avatar_url=avatar_url_for(user, session),
    )


def _attachment_read(asset: MediaAsset) -> MessageAttachment:
    """A media asset as a message attachment — the metadata, never the bytes.

    ``served_at`` is the row's own relative path (§14.11); the client fetches the
    bytes through the same authenticated ``GET /media/{id}`` a post image uses, so a
    message attachment never needs a second, public URL and never bypasses the
    per-conversation read check in ``media.serve``.
    """

    return MessageAttachment(
        id=str(asset.id),
        kind=asset.kind.value if isinstance(asset.kind, MediaKind) else str(asset.kind),
        mime_type=asset.mime_type,
        width=asset.width,
        height=asset.height,
        size_bytes=asset.size_bytes,
        served_at=asset.served_at,
    )


def message_read(
    message: Message,
    session: Session,
    media: MediaAsset | None = None,
    *,
    viewer: User | None = None,
    reactions: list[ReactionSummary] | object = _UNSET,
    reply_to: ReplyReference | None | object = _UNSET,
) -> MessageRead:
    """One message, with its body replaced by a tombstone if it was soft-deleted.

    ``media`` is an optional pre-loaded attachment for the batch paths
    (:func:`list_messages`, :func:`conversation_reads`) that resolve a page's assets
    in one query and hand each row its own — so a thread of photos is not an N+1.
    When it is omitted the row's own ``media_id`` is loaded on demand, which is the
    single-message path (:func:`send`, :func:`edit`) where there is only ever one.
    """

    deleted = message.deleted_at is not None
    attachment: MessageAttachment | None = None
    if not deleted and message.media_id is not None:
        asset = media if media is not None else session.get(MediaAsset, message.media_id)
        if asset is not None:
            attachment = _attachment_read(asset)

    # Phase 38D — reactions and the reply reference. Both are batchable: the paged
    # readers resolve a whole page in one query each and hand each row its own, so a
    # thread of reacted replies is not an N+1. When they are omitted (the
    # single-message paths: send, edit, one reaction toggle), they are computed here
    # for this one message.
    if reactions is _UNSET:
        reactions = _reactions_for(session, [message], viewer).get(message.id, [])
    if reply_to is _UNSET:
        reply_to = _reply_refs_for(session, [message]).get(message.id)

    return MessageRead(
        id=str(message.id),
        conversation_id=str(message.conversation_id),
        sender=_summary(message.sender, session),
        # The column is NOT NULL and stays that way on disk; nulling it here is
        # what turns a deleted row into a tombstone instead of exposing its text.
        # A media-only message stores "" on disk (the column keeps its NOT NULL
        # constraint) and reads back as null, so a bare image is never an
        # empty-looking bubble.
        body=None if deleted else (message.body or None),
        client_message_id=message.client_message_id,
        created_at=message.created_at.isoformat(),
        edited_at=message.edited_at.isoformat() if message.edited_at else None,
        deleted_at=message.deleted_at.isoformat() if message.deleted_at else None,
        # A tombstone reveals neither its text nor its attachment, so a deleted
        # photo message reads back as "This message was deleted" with nothing else.
        media=attachment,
        # A tombstone carries no reactions forward; its reply context is preserved
        # because that context describes the *other* message, which the reader may
        # still be able to read (``reply_to.deleted`` says whether they can).
        reactions=[] if deleted else (reactions or []),  # type: ignore[arg-type]
        reply_to=reply_to,  # type: ignore[arg-type]
        forwarded=message.forwarded_from_message_id is not None,
    )
def _reactions_for(
    session: Session, messages: list[Message], viewer: User | None
) -> dict[uuid.UUID, list[ReactionSummary]]:
    """Every message's reactions, grouped, in **one** query for the whole page.

    A per-message count would be an N+1 across a page. One ``SELECT`` over the
    distinct message ids gives every ``(message_id, emoji, user_id)`` row, and the
    grouping (count, and whether the caller is one of them) happens in Python over
    a set already bounded by the page size.

    Tombstones are skipped: a deleted message carries no reactions, and including
    them would let a deleted row keep a visible reaction count.
    """

    if viewer is None or not messages:
        return {}
    ids = [m.id for m in messages if m.deleted_at is None]
    if not ids:
        return {}
    rows = session.execute(
        select(
            MessageReaction.message_id,
            MessageReaction.emoji,
            MessageReaction.user_id,
        ).where(MessageReaction.message_id.in_(ids))
    ).all()

    grouped: dict[uuid.UUID, dict[str, dict[str, object]]] = {}
    for message_id, emoji, user_id in rows:
        bucket = grouped.setdefault(message_id, {}).setdefault(
            emoji, {"count": 0, "reacted": False}
        )
        bucket["count"] = int(bucket["count"]) + 1
        if user_id == viewer.id:
            bucket["reacted"] = True

    # A stable order: most reactions first, then the canonical whitelist order, so
    # two clients never disagree about which chip leads.
    canonical = {emoji: index for index, emoji in enumerate(ALLOWED_REACTIONS)}
    return {
        message_id: [
            ReactionSummary(
                emoji=emoji, count=int(data["count"]), reacted=bool(data["reacted"])
            )
            for emoji, data in sorted(
                bucket.items(),
                key=lambda item: (-int(item[1]["count"]), canonical.get(item[0], 99)),
            )
        ]
        for message_id, bucket in grouped.items()
    }


def _reply_reference(message: Message, session: Session) -> ReplyReference:
    """Flatten one target message into the short reference a reply bubble shows.

    The body is truncated to ``REPLY_PREVIEW_MAX`` **on the server**, so the client
    never has to slice server text; a tombstone reports ``deleted`` and carries no
    body, so the reply renders "original message unavailable" from a server fact.
    """

    deleted = message.deleted_at is not None
    body = None if deleted else (message.body or None)
    if body is not None and len(body) > REPLY_PREVIEW_MAX:
        body = body[:REPLY_PREVIEW_MAX]
    return ReplyReference(
        message_id=str(message.id),
        sender=_summary(message.sender, session),
        body=body,
        # A tombstone reveals neither its text nor its attachment, so a media flag
        # on a deleted original would leak that it *had* one.
        has_media=(not deleted) and message.media_id is not None,
        deleted=deleted,
    )


def _reply_refs_for(
    session: Session, messages: list[Message]
) -> dict[uuid.UUID, ReplyReference]:
    """The reply reference of every message in a page that has one, in one query.

    ``reply_to_message_id`` carries a real foreign key, so a non-null pointer
    always names a row that exists (a hard-deleted target sets the pointer NULL,
    and a soft-deleted one keeps the row). The targets are loaded together and the
    sender is eager-loaded, so a page of replies is two queries, not one per row.
    """

    reply_ids = {
        m.reply_to_message_id for m in messages if m.reply_to_message_id is not None
    }
    if not reply_ids:
        return {}
    targets = {
        target.id: target
        for target in session.scalars(
            select(Message)
            .options(selectinload(Message.sender))
            .where(Message.id.in_(reply_ids))
        )
    }
    refs: dict[uuid.UUID, ReplyReference] = {}
    for message in messages:
        if message.reply_to_message_id is None:
            continue
        target = targets.get(message.reply_to_message_id)
        if target is None:
            # Unreachable with the FK in place; skipped rather than fabricated so a
            # broken pointer shows no reply context instead of a false one.
            continue
        refs[message.id] = _reply_reference(target, session)
    return refs


def _message_reads(
    session: Session, messages: list[Message], viewer: User | None
) -> list[MessageRead]:
    """A whole page of message read models with the batch lookups done once.

    Three queries regardless of page size: the page's attachments, its reactions,
    and its reply references. This is the single door the paged readers use, so the
    reaction/reply shape cannot drift between ``GET /conversations`` and
    ``GET /conversations/{id}/messages``.
    """

    reactions = _reactions_for(session, messages, viewer)
    replies = _reply_refs_for(session, messages)
    media_by_id = _media_by_id(session, messages)
    return [
        message_read(
            message,
            session,
            media_by_id.get(message.media_id) if message.media_id else None,
            viewer=viewer,
            reactions=reactions.get(message.id, []),
            reply_to=replies.get(message.id),
        )
        for message in messages
    ]


# --- reading conversations ---------------------------------------------------


def _unread_counts(
    session: Session, conversation_ids: list[uuid.UUID], viewer: User
) -> dict[uuid.UUID, int]:
    """Unread counts for a whole page, in **one** query.

    A count per conversation would be an N+1 across up to a hundred rows. Joining
    to the viewer's own membership row carries the read pointer into the same
    query, so the "after my pointer" comparison happens in SQL against the
    ``(conversation_id, created_at, id)`` index rather than in Python.

    A conversation the caller did not feature in the result simply has no entry;
    that is 0, and ``dict.get`` supplies it.
    """

    if not conversation_ids:
        return {}

    anchor = Message.__table__.alias("read_anchor")
    statement = (
        select(Message.conversation_id, func.count(Message.id))
        .join(
            ConversationMember.__table__,
            and_(
                ConversationMember.__table__.c.conversation_id
                == Message.__table__.c.conversation_id,
                ConversationMember.__table__.c.user_id == viewer.id,
            ),
        )
        .outerjoin(
            anchor,
            anchor.c.id == ConversationMember.__table__.c.last_read_message_id,
        )
        .where(
            Message.__table__.c.conversation_id.in_(conversation_ids),
            # You cannot unread what you just wrote. Without this the sender sees
            # their own conversation as unread, which is nonsense.
            Message.__table__.c.sender_id != viewer.id,
            or_(
                anchor.c.id.is_(None),
                Message.__table__.c.created_at > anchor.c.created_at,
                and_(
                    Message.__table__.c.created_at == anchor.c.created_at,
                    Message.__table__.c.id > anchor.c.id,
                ),
            ),
        )
        .group_by(Message.__table__.c.conversation_id)
    )
    return {
        conversation_id: int(total)
        for conversation_id, total in session.execute(statement)
    }


def _sorted_members(conversation: Conversation) -> list[ConversationMember]:
    """A deterministic member order: who joined first, id breaking any tie."""

    return sorted(conversation.members, key=lambda m: (m.joined_at, str(m.user_id)))


def _media_by_id(
    session: Session, messages: list[Message]
) -> dict[uuid.UUID, MediaAsset]:
    """The attachment of every message that carries one, in **one** query.

    The batch counterpart to the on-demand load in :func:`message_read`: a thread or a
    page of conversations can reference many attachments, and a lookup per message
    would be an N+1 across the whole page. Only the distinct ``media_id``s that
    actually appear are selected.
    """

    ids = {m.media_id for m in messages if m.media_id is not None}
    if not ids:
        return {}
    return {
        asset.id: asset
        for asset in session.scalars(select(MediaAsset).where(MediaAsset.id.in_(ids)))
    }


def conversation_reads(
    session: Session, conversations: list[Conversation], viewer: User
) -> list[ConversationRead]:
    """Build a whole page of conversation read models without an N+1.

    Four queries for the page regardless of its size: the conversations and their
    members (already eager-loaded by the caller), the last message of each, the
    attachments those last messages carry, and the unread counts.
    """

    if not conversations:
        return []

    last_ids = [
        c.last_message_id for c in conversations if c.last_message_id is not None
    ]
    last_messages: dict[uuid.UUID, Message] = {}
    if last_ids:
        last_messages = {
            message.id: message
            for message in session.scalars(
                select(Message)
                .options(selectinload(Message.sender))
                .where(Message.id.in_(last_ids))
            )
        }

    counts = _unread_counts(session, [c.id for c in conversations], viewer)
    # The last message of every conversation, resolved once for the page (its
    # attachment, reactions and reply reference) rather than per row — the same
    # batch rule `_message_reads` applies to a thread page.
    last_reads = {
        read.id: read
        for read in _message_reads(session, list(last_messages.values()), viewer)
    }

    # Phase 38E — the group avatars for this page, in one query (never an N+1).
    image_ids = {
        c.image_media_id for c in conversations if c.image_media_id is not None
    }
    images: dict[uuid.UUID, str] = {}
    if image_ids:
        images = {
            asset.id: asset.served_at
            for asset in session.scalars(
                select(MediaAsset).where(MediaAsset.id.in_(image_ids))
            )
        }

    results: list[ConversationRead] = []
    for conversation in conversations:
        member = next(
            m for m in conversation.members if m.user_id == viewer.id
        )
        last = last_messages.get(conversation.last_message_id)
        others = [
            m for m in conversation.members if m.user_id != viewer.id
        ]
        # Phase 38G — an aggregate over the *other* members for the newest message.
        # "Delivered" here means the member's pointer names this exact message,
        # which is the honest per-participant fact; the client renders "N of M"
        # rather than pretending everyone read it.
        delivered_count = 0
        if conversation.last_message_id is not None:
            delivered_count = sum(
                1
                for m in others
                if m.delivered_message_id == conversation.last_message_id
            )
        results.append(
            ConversationRead(
                id=str(conversation.id),
                created_by=str(conversation.created_by),
                created_at=conversation.created_at.isoformat(),
                last_message_at=(
                    conversation.last_message_at.isoformat()
                    if conversation.last_message_at
                    else None
                ),
                last_message=(last_reads.get(last.id) if last is not None else None),
                members=[
                    _summary(m.user, session) for m in _sorted_members(conversation)
                ],
                unread_count=counts.get(conversation.id, 0),
                muted=member.muted,
                archived=member.archived,
                kind=(
                    conversation.kind.value
                    if isinstance(conversation.kind, ConversationKind)
                    else str(conversation.kind)
                ),
                title=conversation.title,
                description=conversation.description,
                image_url=(
                    images.get(conversation.image_media_id)
                    if conversation.image_media_id is not None
                    else None
                ),
                my_role=(
                    member.role.value
                    if isinstance(member.role, ConversationRole)
                    else str(member.role)
                ),
                delivered_count=delivered_count,
                other_member_count=len(others),
            )
        )
    return results


def _find_member(
    session: Session, viewer: User, raw_id: str
) -> tuple[Conversation, ConversationMember]:
    """The caller's conversation with this id, plus their membership row — or 404.

    ``parse_id`` answers 404 for a malformed id so the route is not a
    UUID-format oracle, and the membership filter is part of the lookup rather
    than a check afterwards.
    """

    conversation_id = parse_id(raw_id, "conversation")
    member = session.scalar(
        select(ConversationMember)
        .options(
            selectinload(ConversationMember.conversation).selectinload(
                Conversation.members
            ).selectinload(ConversationMember.user),
        )
        .where(
            ConversationMember.conversation_id == conversation_id,
            ConversationMember.user_id == viewer.id,
        )
    )
    if member is None:
        raise _conversation_not_found()
    return member.conversation, member


# --- opening a conversation --------------------------------------------------


def _may_message(session: Session, viewer: User, target: User) -> bool:
    """Whether these two may have a conversation at all.

    Two conditions, and they deliberately collapse into one boolean because the
    caller turns both into the same 403:

    * an **accepted** connection exists between them. §22.1: "messaging between
      strangers needs a relationship rule", and Phase 4's ``accepted`` row is the
      only such relationship the platform has. A pending request is not acceptance.
    * the target has not turned messages off (§7.5). A missing privacy row means
      the column default, which is ``allow_messages = true`` — read without
      creating one, because a read must not write.
    """

    connected = session.scalar(
        select(Connection.id).where(
            Connection.status == ConnectionStatus.ACCEPTED,
            or_(
                and_(
                    Connection.requester_id == viewer.id,
                    Connection.addressee_id == target.id,
                ),
                and_(
                    Connection.requester_id == target.id,
                    Connection.addressee_id == viewer.id,
                ),
            ),
        )
    )
    if connected is None:
        return False

    privacy = session.get(ProfilePrivacy, target.id)
    return privacy is None or privacy.allow_messages


def _load_by_direct_key(
    session: Session, key: str
) -> Conversation | None:
    return session.scalar(
        select(Conversation)
        .options(selectinload(Conversation.members).selectinload(ConversationMember.user))
        .where(Conversation.direct_key == key)
    )


def create_or_reuse(
    session: Session, viewer: User, target_id: uuid.UUID
) -> tuple[ConversationRead, bool]:
    """``POST /conversations`` — returns the conversation and whether it was created.

    **201 only when a row was actually inserted.** §7.3 says "Open (or reuse)", so
    a second request between the same two people is the same conversation, not a
    second one. Reuse answers 200: claiming to have created a resource that already
    existed is the same lie Phase 4 refused to tell for a duplicate connection
    request.

    The pair is identified by ``direct_key`` rather than by a "does one exist?"
    check, so two simultaneous opens cannot produce two threads. If the second
    INSERT still loses the race, the unique index decides and this returns the
    winner's row instead of a 500.
    """

    if target_id == viewer.id:
        raise _self_conversation()
    target = session.get(User, target_id)
    if target is None:
        raise _no_such_user()
    if not _may_message(session, viewer, target):
        raise _cannot_start_conversation()

    key = _direct_key(viewer.id, target_id)

    existing = _load_by_direct_key(session, key)
    if existing is not None:
        return conversation_reads(session, [existing], viewer)[0], False

    conversation = Conversation(created_by=viewer.id, direct_key=key)
    session.add(conversation)
    try:
        session.flush()  # the members need the id
        session.add_all(
            [
                ConversationMember(conversation_id=conversation.id, user_id=viewer.id),
                ConversationMember(
                    conversation_id=conversation.id, user_id=target_id
                ),
            ]
        )
        session.commit()
    except IntegrityError as exc:
        # Lost the race. The unique index decided, not us, and the loser gets the
        # winner's conversation rather than a 500.
        session.rollback()
        existing = _load_by_direct_key(session, key)
        if existing is None:
            raise _cannot_start_conversation() from exc
        return conversation_reads(session, [existing], viewer)[0], False

    session.refresh(conversation)
    created = _load_by_direct_key(session, key)
    assert created is not None  # just committed; the reload only populates members
    return conversation_reads(session, [created], viewer)[0], True
# --- listing and detail ------------------------------------------------------


def list_for(
    session: Session,
    viewer: User,
    limit: int = CONVERSATION_PAGE_DEFAULT,
    cursor: str | None = None,
) -> ConversationPage:
    """``GET /conversations`` — the caller's threads, newest activity first.

    Ordered by ``last_message_at DESC NULLS LAST, id DESC`` (§14.6's index) and
    paged on **that same key**. Paging on anything else is how a row slips through
    the gap when a message arrives mid-scroll.

    ``NULLS LAST`` means a conversation with no messages sorts to the end, and the
    cursor has to cope: once the walk reaches the null tail the boundary is "still
    null, and a smaller id", which is a different predicate from the ordinary one.
    Both are handled rather than pretending the column is non-null.
    """

    statement = (
        select(Conversation)
        .join(
            ConversationMember,
            ConversationMember.conversation_id == Conversation.id,
        )
        .where(ConversationMember.user_id == viewer.id)
    )

    boundary = decode_cursor(cursor)
    if boundary is not None:
        sort_at, row_id = boundary
        if sort_at is None:
            statement = statement.where(
                and_(
                    Conversation.last_message_at.is_(None),
                    Conversation.id < row_id,
                )
            )
        else:
            statement = statement.where(
                or_(
                    Conversation.last_message_at < sort_at,
                    and_(
                        Conversation.last_message_at == sort_at,
                        Conversation.id < row_id,
                    ),
                )
            )

    rows = list(
        session.scalars(
            statement.options(
                selectinload(Conversation.members).selectinload(
                    ConversationMember.user
                )
            )
            .order_by(
                Conversation.last_message_at.desc().nullslast(),
                Conversation.id.desc(),
            )
            # One row more than asked for: that is how has_more is known without a
            # COUNT, which is the whole point of keyset over offset.
            .limit(limit + 1)
        )
    )
    has_more = len(rows) > limit
    page = rows[:limit]
    # The next page continues below the *last* row of this one — which, since the
    # page is fetched newest-first, is its oldest.
    oldest = page[-1] if page and has_more else None
    return ConversationPage(
        items=conversation_reads(session, page, viewer),
        next_cursor=(
            encode_cursor(oldest.last_message_at, oldest.id) if oldest else None
        ),
        has_more=has_more,
    )


def detail(session: Session, viewer: User, raw_id: str) -> ConversationRead:
    """``GET /conversations/{id}`` — members and last message, members only."""

    conversation, _ = _find_member(session, viewer, raw_id)
    return conversation_reads(session, [conversation], viewer)[0]
# --- messages ----------------------------------------------------------------


def list_messages(
    session: Session,
    viewer: User,
    raw_id: str,
    limit: int = MESSAGE_PAGE_DEFAULT,
    cursor: str | None = None,
    since: uuid.UUID | None = None,
) -> MessagePage:
    """``GET /conversations/{id}/messages`` — always oldest → newest within the page.

    Two paging directions, because the client needs both:

    * ``cursor`` walks **backwards** through history. The database is asked for the
      newest rows below the boundary (so the index can walk it) and the page is
      reversed before returning, which is what puts the thread the right way up.
    * ``since`` is §7.2's polling affordance — "everything after this message",
      for the 5–10s focused-thread poll. It is a message id rather than a timestamp
      because timestamps are not unique, and a tie would silently drop a message.

    No cursor and no ``since`` returns the **most recent** page, because that is
    what a thread shows when it is opened.
    """

    conversation, _ = _find_member(session, viewer, raw_id)
    base = (
        select(Message)
        .options(selectinload(Message.sender))
        .where(Message.conversation_id == conversation.id)
    )

    if since is not None:
        anchor = session.get(Message, since)
        if anchor is None or anchor.conversation_id != conversation.id:
            # A message id belonging to a different conversation must not become a
            # way to read a conversation the caller is not a member of.
            raise _message_not_found()
        rows = list(
            session.scalars(
                base.where(
                    or_(
                        Message.created_at > anchor.created_at,
                        and_(
                            Message.created_at == anchor.created_at,
                            Message.id > anchor.id,
                        ),
                    )
                )
                .order_by(Message.created_at, Message.id)
                .limit(limit + 1)
            )
        )
        has_more = len(rows) > limit
        items = rows[:limit]
        newest = items[-1] if items and has_more else None
        return MessagePage(
            items=_message_reads(session, items, viewer),
            next_cursor=(
                encode_cursor(newest.created_at, newest.id) if newest else None
            ),
            has_more=has_more,
        )

    boundary = decode_cursor(cursor)
    if boundary is not None:
        sort_at, row_id = boundary
        base = base.where(
            or_(
                Message.created_at < sort_at,
                and_(
                    Message.created_at == sort_at,
                    Message.id < row_id,
                ),
            )
        )

    newest_first = list(
        session.scalars(
            base.order_by(
                Message.created_at.desc(), Message.id.desc()
            ).limit(limit + 1)
        )
    )
    has_more = len(newest_first) > limit
    page = list(reversed(newest_first[:limit]))  # <- oldest → newest within the page
    oldest = page[0] if page and has_more else None
    return MessagePage(
        items=_message_reads(session, page, viewer),
        next_cursor=(
            encode_cursor(oldest.created_at, oldest.id) if oldest else None
        ),
        has_more=has_more,
    )
# --- sending, reading up to, soft delete ------------------------------------


def _cannot_send() -> ApiError:
    """A deliberate 409 rather than a leaked integrity error. See ``send``."""

    return ApiError(
        status_code=409,
        code=ErrorCode.CONFLICT,
        message="That message could not be sent. Please try again.",
    )


def _attachment_not_allowed() -> ApiError:
    """422 when a message names an attachment that may not be used.

    Three distinct refusals collapse into one code, on purpose: an id that is not
    the caller's asset, one that does not exist, and one that is a ``document``
    rather than a photo or video. A per-case code or message would let a caller
    probe which media ids exist (§16), so the shape is the same as any other
    validation failure and says nothing about *why*.
    """

    return ApiError(
        status_code=422,
        code=ErrorCode.VALIDATION_ERROR,
        message="Some of the details provided were not valid.",
        details=[
            error_detail(
                "media_id",
                "Attach one of your own photos or videos.",
                "value_error",
            )
        ],
    )


def _resolve_attachment(
    session: Session, viewer: User, media_id: uuid.UUID | None
) -> uuid.UUID | None:
    """Validate a requested attachment and return the id to store, or ``None``.

    The asset must belong to the caller and be an image or a video. Ownership is
    checked first (a message may only carry *its sender's* upload — the same rule
    ``media.find_owned`` enforces for a photo), then kind (a private document is
    never a message attachment, §11.5). Both collapse to :func:`_attachment_not_allowed`
    so the two cases are indistinguishable to a caller.
    """

    if media_id is None:
        return None
    asset = session.scalar(
        select(MediaAsset).where(
            MediaAsset.id == media_id,
            MediaAsset.owner_id == viewer.id,
        )
    )
    if asset is None:
        raise _attachment_not_allowed()
    kind = asset.kind.value if isinstance(asset.kind, MediaKind) else str(asset.kind)
    if kind not in (MediaKind.IMAGE.value, MediaKind.VIDEO.value):
        raise _attachment_not_allowed()
    return media_id


def _resolve_reply(
    session: Session,
    conversation: Conversation,
    reply_to_message_id: uuid.UUID | None,
) -> uuid.UUID | None:
    """Validate a reply pointer and return the id to store, or ``None``.

    The target must be a **live** message in the **same** conversation the caller
    belongs to. Both facts are checked against the stored row, never the request:

    * A pointer into another conversation would let a caller quote — and thus
      surface — content from a thread they are not in. That is refused with the
      same 404 a foreign message id produces everywhere else.
    * A deleted target is refused too: quoting a tombstone would imply there is
      text to quote, and the reply model already renders "original unavailable"
      from a pointer that later goes null.
    """

    if reply_to_message_id is None:
        return None
    target = session.get(Message, reply_to_message_id)
    if (
        target is None
        or target.conversation_id != conversation.id
        or target.deleted_at is not None
    ):
        raise _message_not_found()
    return target.id


def send(
    session: Session, viewer: User, raw_id: str, payload: MessageCreate
) -> tuple[MessageRead, bool]:
    """``POST /conversations/{id}/messages`` — the message, and whether it is new.

    **The sender is ``viewer``, always.** It is never read from ``payload``, and
    ``MessageCreate`` has no field it could be read from; a client that tries to
    supply one is refused by ``extra="forbid"`` before it reaches here.

    ``client_message_id`` makes a retried send safe (§18). A repeat returns the
    message that already exists with **200**, because nothing was created — the
    same reasoning Phase 4 used for a duplicate connection request. If two retries
    race, the unique index rejects the loser and the loser re-reads the winner's
    row rather than surfacing an integrity error to a person.
    """

    conversation, _ = _find_member(session, viewer, raw_id)

    # The attachment is validated before anything is stored: it must be the caller's
    # own photo or video. Done here rather than in the schema because ownership and
    # kind are facts about a row the schema layer cannot see.
    media_id = _resolve_attachment(session, viewer, payload.media_id)
    # Phase 38D — a reply pointer must name a live message in *this* conversation.
    reply_id = _resolve_reply(session, conversation, payload.reply_to_message_id)

    # The recipients are **every other member**. Phase 5 wrote this as
    # ``next(...)`` because V1 was 1:1 and exactly one non-caller member existed —
    # which raises ``StopIteration`` the moment a group has two others. It is now a
    # filter over the membership rows, so it is correct for one other member
    # (1:1 — unchanged behaviour) and for a group alike. Derived from the
    # conversation, never from the request body — ``MessageCreate`` has no field a
    # recipient could be read from, and the sender is ``viewer`` alone.
    recipients = [
        member.user_id
        for member in _sorted_members(conversation)
        if member.user_id != viewer.id
    ]

    def _by_key() -> Message | None:
        return session.scalar(
            select(Message)
            .options(selectinload(Message.sender))
            .where(
                Message.conversation_id == conversation.id,
                Message.sender_id == viewer.id,
                Message.client_message_id == payload.client_message_id,
            )
        )

    if payload.client_message_id is not None:
        existing = _by_key()
        if existing is not None:
            return message_read(existing, session, viewer=viewer), False

    message = Message(
        conversation_id=conversation.id,
        sender_id=viewer.id,
        # A photo with no caption has a NULL body on the wire, and the column is
        # NOT NULL — so it stores the empty string. The read model turns "" back
        # into "no text" for the client, and a tombstone still nulls it.
        body=payload.body or "",
        media_id=media_id,
        client_message_id=payload.client_message_id,
        reply_to_message_id=reply_id,
    )
    session.add(message)
    try:
        session.flush()
    except IntegrityError as exc:
        session.rollback()
        winner = _by_key() if payload.client_message_id is not None else None
        if winner is None:
            raise _cannot_send() from exc
        return message_read(winner, session, viewer=viewer), False

    # Advance the conversation's activity pointer, and only ever forwards. Two
    # messages sent in the same instant can finish committing out of order, and
    # without this the conversation could end up pointing at the *older* one.
    if (
        conversation.last_message_at is None
        or message.created_at >= conversation.last_message_at
    ):
        conversation.last_message_at = message.created_at
        conversation.last_message_id = message.id

    session.add(conversation)
    # Commit the message and the conversation pointer together: no notification
    # row is created for a chat message (see the note near _MESSAGE_TITLE's old
    # home — chat lives in the Messages section, not the Notifications inbox).
    session.commit()
    session.refresh(message)

    # Phase 2 realtime: ONLY now, after the commit returned. A rollback at any
    # point above would leave the recipient holding an event for a message that
    # does not exist, and no client-side reconciliation repairs that.
    #
    # `created` is false on the idempotent paths above (already stored, or lost
    # a race), and both returned before reaching here — so this fires once per
    # stored message and never for a retry.
    for recipient in recipients:
        messaging_events.message_created(
            recipient_user_id=str(recipient),
            message_id=str(message.id),
            conversation_id=str(message.conversation_id),
            sender_user_id=str(message.sender_id),
            created_at=message.created_at.isoformat(),
            body=message.body,
            client_message_id=message.client_message_id,
        )

    return message_read(message, session, viewer=viewer), True


def mark_read(
    session: Session, viewer: User, raw_id: str, message_id: uuid.UUID
) -> None:
    """``POST /conversations/{id}/read`` — move the caller's own read pointer.

    Two rules:

    * **Only the caller's row moves.** Read state is per member; touching anybody
      else's would be marking their mail for them.
    * **Only forwards.** A read receipt is a pointer that advances (§7.4). A stale
      client re-sending an old message id must not un-read everything after it —
      that would make unread counts grow on a routine retry.
    """

    conversation, member = _find_member(session, viewer, raw_id)

    message = session.get(Message, message_id)
    if message is None or message.conversation_id != conversation.id:
        # Same 404 as "no such conversation": the caller must not be able to probe
        # for message ids in a thread they are not a member of.
        raise _message_not_found()

    if member.last_read_message_id is not None:
        current = session.get(Message, member.last_read_message_id)
        if current is not None and (
            current.created_at,
            current.id,
        ) >= (message.created_at, message.id):
            return  # already read this far, or further

    member.last_read_message_id = message.id
    session.add(member)
    session.commit()

    # Phase 2 realtime: after the commit, and only because the pointer actually
    # moved. The early return above fires no event — re-announcing a read that
    # did not change would make the recipient's UI flicker for nothing.
    #
    # The audience is the other participant, derived from the conversation's own
    # membership rows, and the reader is `viewer` — the authenticated caller.
    # Neither value came from the request.
    recipients = [
        other.user_id
        for other in _sorted_members(conversation)
        if other.user_id != viewer.id
    ]
    # Phase 38G — the reader's own read-receipt preference gates the *signal*, not
    # the pointer: their unread count still moves (the pointer is written above),
    # but the other members are never told. Enforced here on the server, so a
    # client cannot reveal a receipt the account asked to withhold.
    if read_receipts_visible(session, viewer):
        for recipient in recipients:
            messaging_events.conversation_read(
                recipient_user_id=str(recipient),
                conversation_id=str(conversation.id),
                reader_user_id=str(viewer.id),
                last_read_message_id=str(message.id),
                read_at=datetime.now(UTC).isoformat(),
            )


def soft_delete(session: Session, viewer: User, raw_id: str) -> None:
    """``DELETE /messages/{id}`` — the **sender** only; the row keeps its slot.

    §14.6: "a deleted row keeps its slot with a tombstone". The row is stamped, not
    removed, so the message does not jump position in a thread somebody else is
    reading; :func:`message_read` turns it into a tombstone with no body.

    A non-member and a non-sender both get the same 404. The message is in a
    conversation the caller belongs to, so there is nothing to enumerate — but a
    distinct "you are not the sender" answer would still be more information than
    the caller needs, and this endpoint has no legitimate reason to give it.
    """

    message_id = parse_id(raw_id, "message")
    message = session.get(Message, message_id)
    if message is None:
        raise _message_not_found()

    member = session.scalar(
        select(ConversationMember).where(
            ConversationMember.conversation_id == message.conversation_id,
            ConversationMember.user_id == viewer.id,
        )
    )
    if member is None or message.sender_id != viewer.id:
        raise _message_not_found()

    if message.deleted_at is not None:
        return  # already deleted; a repeat is a no-op, not a second tombstone

    message.deleted_at = _now()
    message.deleted_by = viewer.id
    session.add(message)
    session.commit()

    # Phase 38D realtime: after the commit, to the other member(s). A soft delete
    # changes what *they* see ("This message was deleted"), so without an event a
    # reader keeps the old text until their next focus or poll. The recipients are
    # the conversation's other members, derived from the membership rows — never
    # from the request; the deleter already holds the tombstone from the 204.
    recipients = [
        member.user_id
        for member in session.scalars(
            select(ConversationMember).where(
                ConversationMember.conversation_id == message.conversation_id,
                ConversationMember.user_id != viewer.id,
            )
        )
    ]
    for recipient in recipients:
        messaging_events.message_deleted(
            recipient_user_id=str(recipient),
            message_id=str(message.id),
            conversation_id=str(message.conversation_id),
            deleted_at=message.deleted_at.isoformat(),
        )


def edit(
    session: Session, viewer: User, raw_id: str, payload: MessageUpdate
) -> MessageRead:
    """``PATCH /messages/{message_id}`` — rewrite the text of **my own** message.

    Four rules, each stated in the place that enforces it:

    * **Author only, answered with a 404.** A non-member, a member who is not
      the sender, and an unknown id all receive the same "not found" — the same
      anti-enumeration trade :func:`soft_delete` makes, for the same reason: a
      distinct "you are not the author" would confirm a message exists in a
      thread the caller has no business probing.
    * **A tombstone is final.** A deleted message keeps its slot with no body
      (§14.6); re-attaching text to it would resurrect content both participants
      chose to remove, so an edit of a deleted message is a 404 as well.
    * **Identical text is a no-op.** ``edited_at`` is a claim that the content
      changed, and stamping it when it did not would make every client render a
      misleading "Edited" label off a double-tapped Save. The stored row is
      returned untouched.
    * **The server stamps the time.** ``payload`` cannot carry ``edited_at`` —
      ``extra="forbid"`` refuses it with a 422 — and the value written here is
      the only clock that matters.

    ``client_message_id`` and ``created_at`` are never touched: an edit rewrites
    text, not identity or ordering, so ids and positions stay stable in every
    thread that already holds the message.
    """

    message_id = parse_id(raw_id, "message")
    message = session.scalar(
        select(Message)
        .options(
            selectinload(Message.sender),
            selectinload(Message.conversation).selectinload(
                Conversation.members
            ),
        )
        .where(Message.id == message_id)
    )
    if message is None:
        raise _message_not_found()

    member = session.scalar(
        select(ConversationMember).where(
            ConversationMember.conversation_id == message.conversation_id,
            ConversationMember.user_id == viewer.id,
        )
    )
    if member is None or message.sender_id != viewer.id:
        raise _message_not_found()

    if message.deleted_at is not None:
        raise _message_not_found()

    if message.body == payload.body:
        # Nothing changed: no commit, no event, no second "Edited" label.
        return message_read(message, session, viewer=viewer)

    message.body = payload.body
    message.edited_at = _now()
    session.add(message)
    session.commit()
    session.refresh(message)

    # Phase 14 realtime: only after the commit, and only when the text actually
    # changed (the no-op arm above returned already). The audience is the other
    # member, derived from the conversation's own membership rows — the editor
    # hears nothing because their device holds the canonical row the REST
    # response is about to return.
    recipients = [
        other.user_id
        for other in _sorted_members(message.conversation)
        if other.user_id != viewer.id
    ]
    for recipient in recipients:
        messaging_events.message_updated(
            recipient_user_id=str(recipient),
            message_id=str(message.id),
            conversation_id=str(message.conversation_id),
            sender_user_id=str(message.sender_id),
            edited_at=message.edited_at.isoformat(),
            body=message.body,
        )

    return message_read(message, session, viewer=viewer)


# --- Phase 38D: reactions, pins, forwards, search ----------------------------


def _bad_reaction() -> ApiError:
    """422 for a reaction outside the fixed set.

    The schema already rejects one, so reaching here means an internal caller
    bypassed the request model. Same shape as any validation failure and says
    nothing about *why* the value was refused.
    """

    return ApiError(
        status_code=422,
        code=ErrorCode.VALIDATION_ERROR,
        message="Some of the details provided were not valid.",
        details=[error_detail("emoji", "Choose one of the offered reactions.", "value_error")],
    )


def _message_member(
    session: Session, viewer: User, raw_id: str
) -> tuple[Message, Conversation]:
    """Load one message **and** prove the caller is a member of its conversation.

    The single door for every per-message write in this section (react, pin,
    forward). Membership is checked here rather than in each caller, and every
    failure — a malformed id, an unknown message, a message in a conversation the
    caller is not in — collapses to the same 404, so the endpoint is never an
    existence oracle.
    """

    message_id = parse_id(raw_id, "message")
    message = session.scalar(
        select(Message)
        .options(selectinload(Message.sender))
        .where(Message.id == message_id)
    )
    if message is None:
        raise _message_not_found()
    member = session.scalar(
        select(ConversationMember).where(
            ConversationMember.conversation_id == message.conversation_id,
            ConversationMember.user_id == viewer.id,
        )
    )
    if member is None:
        raise _message_not_found()
    conversation = session.get(Conversation, message.conversation_id)
    if conversation is None:  # pragma: no cover - FK guarantees it
        raise _message_not_found()
    return message, conversation


def _other_recipients(conversation: Conversation, viewer: User) -> list[uuid.UUID]:
    """Everyone in the conversation except the caller — the event audience.

    Derived from the membership rows (already loaded by ``_find_member`` /
    ``_message_member``), never from the request. V1 is 1:1 so this is one id, but
    it is written as a filter so it stays correct when groups arrive.
    """

    return [m.user_id for m in conversation.members if m.user_id != viewer.id]


def add_reaction(
    session: Session, viewer: User, raw_message_id: str, emoji: str
) -> MessageRead:
    """``POST /messages/{id}/reactions`` — add the caller's own reaction.

    **The reactor is ``viewer``, always.** There is no user field in the body, and
    ``ReactionCreate`` forbids one. The emoji is re-checked here against
    ``ALLOWED_REACTIONS`` (the schema already did) because the service is the
    authority for a call that might not have come through the request model.

    Idempotent: reacting twice with the same emoji is the same row. The unique
    ``(message_id, user_id, emoji)`` index decides a race — a loser rolls back and
    treats it as "already reacted", which is the intended end state, so a
    double-tapped chip never errors.
    """

    if emoji not in ALLOWED_REACTIONS:
        raise _bad_reaction()
    message, conversation = _message_member(session, viewer, raw_message_id)
    if message.deleted_at is not None:
        # Reacting to a tombstone would put a visible chip on deleted content.
        raise _message_not_found()

    existing = session.scalar(
        select(MessageReaction).where(
            MessageReaction.message_id == message.id,
            MessageReaction.user_id == viewer.id,
            MessageReaction.emoji == emoji,
        )
    )
    if existing is None:
        session.add(
            MessageReaction(message_id=message.id, user_id=viewer.id, emoji=emoji)
        )
        try:
            session.commit()
        except IntegrityError:
            # Lost the race against another device: the row exists, which is the
            # requested state. No second event.
            session.rollback()
        else:
            for recipient in _other_recipients(conversation, viewer):
                messaging_events.message_reaction(
                    recipient_user_id=str(recipient),
                    message_id=str(message.id),
                    conversation_id=str(message.conversation_id),
                    emoji=emoji,
                    reactor_user_id=str(viewer.id),
                    added=True,
                )

    return message_read(message, session, viewer=viewer)


def remove_reaction(
    session: Session, viewer: User, raw_message_id: str, emoji: str
) -> MessageRead:
    """``DELETE /messages/{id}/reactions/{emoji}`` — remove the caller's own.

    Only the caller's own row can be removed: the lookup is filtered by
    ``user_id == viewer.id``, so there is no way to strip somebody else's
    reaction. Removing a reaction that is not there is a no-op that emits no
    event — a repeat is not a change.
    """

    if emoji not in ALLOWED_REACTIONS:
        raise _bad_reaction()
    message, conversation = _message_member(session, viewer, raw_message_id)

    existing = session.scalar(
        select(MessageReaction).where(
            MessageReaction.message_id == message.id,
            MessageReaction.user_id == viewer.id,
            MessageReaction.emoji == emoji,
        )
    )


def set_pinned(
    session: Session,
    viewer: User,
    raw_id: str,
    message_id: uuid.UUID,
    pinned: bool,
) -> None:
    """``POST``/``DELETE /conversations/{id}/pins`` — pin or unpin one message.

    **Any member of the conversation may pin** (the 1:1 permission model), and the
    caller must be a member of ``raw_id`` — proved by ``_find_member`` — and the
    message must live in that same conversation and be live. A member of thread A
    cannot pin a message from thread B by passing B's message id, because the
    conversation of the *pin* is the path's conversation and the message is
    checked against it.

    Idempotent both ways: pinning twice is one row (the unique index), unpinning a
    message that is not pinned is a no-op. ``pinned = False`` is the unpin.
    """

    conversation, _ = _find_member(session, viewer, raw_id)
    target = session.get(Message, message_id)
    if (
        target is None
        or target.conversation_id != conversation.id
        or target.deleted_at is not None
    ):
        raise _message_not_found()

    existing = session.scalar(
        select(PinnedMessage).where(
            PinnedMessage.conversation_id == conversation.id,
            PinnedMessage.message_id == message_id,
        )
    )

    if pinned:
        if existing is not None:
            return  # already pinned; a repeat changes nothing and emits nothing
        row = PinnedMessage(
            conversation_id=conversation.id,
            message_id=message_id,
            pinned_by=viewer.id,
        )
        session.add(row)
        try:
            session.commit()
        except IntegrityError:
            session.rollback()
            return
        pinned_at = row.pinned_at.isoformat()
    else:
        if existing is None:
            return
        pinned_at = existing.pinned_at.isoformat()
        session.delete(existing)
        session.commit()

    for recipient in _other_recipients(conversation, viewer):
        messaging_events.message_pin(
            recipient_user_id=str(recipient),
            message_id=str(message_id),
            conversation_id=str(conversation.id),
            pinned_by_user_id=str(viewer.id),
            pinned_at=pinned_at,
            pinned=pinned,
        )


def list_pinned(session: Session, viewer: User, raw_id: str) -> list[PinnedMessageRead]:
    """``GET /conversations/{id}/pins`` — the thread's pins, newest first.

    Members only. Each pin carries the message read model (with reactions and any
    reply context) plus who pinned it and when, so the header banner and the pin
    list render from one shape. A message that was deleted *after* being pinned
    still appears — as its tombstone — rather than silently vanishing from a list
    somebody is looking at.
    """

    conversation, _ = _find_member(session, viewer, raw_id)
    rows = list(
        session.scalars(
            select(PinnedMessage)
            .options(
                selectinload(PinnedMessage.message).selectinload(Message.sender),
                selectinload(PinnedMessage.pinned_by_user),
            )
            .where(PinnedMessage.conversation_id == conversation.id)
            .order_by(PinnedMessage.pinned_at.desc(), PinnedMessage.id.desc())
        )
    )
    if not rows:
        return []
    messages = [row.message for row in rows]
    reads = {read.id: read for read in _message_reads(session, messages, viewer)}
    return [
        PinnedMessageRead(
            message=reads[row.message.id],
            pinned_by=_summary(row.pinned_by_user, session),
            pinned_at=row.pinned_at.isoformat(),
        )
        for row in rows
        if row.message.id in reads
    ]



def forward(
    session: Session, viewer: User, raw_message_id: str, payload: ForwardRequest
) -> MessageRead:
    """``POST /messages/{id}/forward`` — copy a message into another thread.

    Two memberships are proved, both from stored rows: the caller is in the
    **source** conversation (``_message_member``) and in the **target**
    (``_find_member``). The target id is the one field the client supplies, and it
    is only ever used after that check — so a caller cannot deliver content into a
    thread they are not in.

    The copy is a **new** message the caller sends: ``sender_id`` is the viewer,
    the body and any attachment are copied, and ``forwarded_from_message_id``
    records the origin so the reader sees an honest "Forwarded" label. A tombstone
    cannot be forwarded (there is no content to carry). The source conversation is
    told nothing — forwarding out of a thread is not an event in that thread.
    """

    source, _source_conversation = _message_member(session, viewer, raw_message_id)
    if source.deleted_at is not None:
        raise _message_not_found()

    target, _ = _find_member(session, viewer, str(payload.conversation_id))

    copy = Message(
        conversation_id=target.id,
        sender_id=viewer.id,
        # A media-only source stores "" on disk; copy it verbatim so the copy is
        # the same shape the read model turns back into "no text".
        body=source.body or "",
        # The attachment id is copied. `media.serve` authorises a read by "a live
        # message in a conversation the viewer belongs to points at this asset", so
        # the target's members can read the bytes through the same authenticated
        # route — the forward is not a bypass, it is a new reference.
        media_id=source.media_id,
        forwarded_from_message_id=source.id,
    )
    session.add(copy)
    session.flush()

    if target.last_message_at is None or copy.created_at >= target.last_message_at:
        target.last_message_at = copy.created_at
        target.last_message_id = copy.id
    session.add(target)
    session.commit()
    session.refresh(copy)

    for recipient in _other_recipients(target, viewer):
        messaging_events.message_forwarded(
            recipient_user_id=str(recipient),
            message_id=str(copy.id),
            conversation_id=str(copy.conversation_id),
            sender_user_id=str(copy.sender_id),
            created_at=copy.created_at.isoformat(),
            body=copy.body or None,
        )

    return message_read(copy, session, viewer=viewer)


def _like_pattern(query: str) -> str:
    """A case-insensitive ``%…%`` pattern with LIKE metacharacters escaped.

    Without escaping, a query of ``%`` matches every message and ``_`` matches any
    single character — a search that silently returns the wrong set. The escape
    character is backslash, matching the ``escape="\\"`` on the ILIKE below.
    """

    escaped = query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def search_messages(
    session: Session,
    viewer: User,
    raw_id: str,
    query: str,
    limit: int = MESSAGE_PAGE_DEFAULT,
    cursor: str | None = None,
) -> MessagePage:
    """``GET /conversations/{id}/search?q=`` — server-side message search.

    **Server-side, never a client-side filter over downloaded history.** A thread
    can be far longer than any page the client holds, so a local search would miss
    most of it and quietly lie. The match runs against ``messages.body`` with a
    case-insensitive ``ILIKE`` over a ``pg_trgm`` GIN index (added by migration
    004), so a substring search in a long thread is an index scan, not a full
    table walk.

    Members only (``_find_member``). Tombstones are excluded — a deleted message
    has no body to match. Paging reuses the thread's keyset cursor: results are
    ordered newest-first and ``cursor`` walks backwards, the same contract as
    ``GET /conversations/{id}/messages``.
    """

    conversation, _ = _find_member(session, viewer, raw_id)
    text = (query or "").strip()
    if not text:
        # An empty query is not "everything"; it is no search. Answering with the
        # whole thread would make the empty state indistinguishable from a match.
        return MessagePage(items=[], next_cursor=None, has_more=False)

    base = (
        select(Message)
        .options(selectinload(Message.sender))
        .where(
            Message.conversation_id == conversation.id,
            Message.deleted_at.is_(None),
            Message.body.ilike(_like_pattern(text), escape="\\"),
        )
    )

    boundary = decode_cursor(cursor)
    if boundary is not None:
        sort_at, row_id = boundary
        base = base.where(
            or_(
                Message.created_at < sort_at,
                and_(
                    Message.created_at == sort_at,
                    Message.id < row_id,
                ),
            )
        )

    newest_first = list(
        session.scalars(
            base.order_by(Message.created_at.desc(), Message.id.desc()).limit(limit + 1)
        )
    )
    has_more = len(newest_first) > limit
    page = list(reversed(newest_first[:limit]))
    oldest = page[0] if page and has_more else None
    return MessagePage(
        items=_message_reads(session, page, viewer),
        next_cursor=(
            encode_cursor(oldest.created_at, oldest.id) if oldest else None
        ),
        has_more=has_more,
    )


# --- Phase 38E: groups --------------------------------------------------------
#
# A group is the **same conversation model** with ``direct_key`` NULL and
# ``kind = 'group'``. Membership is still the composite-PK join table; the new
# things are a name/description/avatar, a per-member ``role``, and an append-only
# membership log. Every rule below is server-authoritative: the actor is the JWT
# subject, the audience is derived from membership, and a refusal to a non-member
# is the same 404 they already get (no existence oracle).

#: The roles permitted to change group *information* (name/description/avatar).
_GROUP_INFO_ROLES = (ConversationRole.OWNER, ConversationRole.ADMIN)
#: The roles permitted to add/remove members and change roles.
_GROUP_MANAGE_ROLES = (ConversationRole.OWNER, ConversationRole.ADMIN)


def _role_of(member: ConversationMember) -> ConversationRole:
    return (
        member.role
        if isinstance(member.role, ConversationRole)
        else ConversationRole(str(member.role))
    )


def _role_value(member: ConversationMember) -> str:
    return _role_of(member).value


def _not_a_group() -> ApiError:
    """404 for "this conversation is not a group" — the same shape as not-found.

    A group operation against a direct thread is answered exactly like a missing
    id, so the endpoint cannot be probed to learn whether a thread is a group.
    """

    return _conversation_not_found()


def _not_permitted() -> ApiError:
    """403 for a membership operation the caller's role does not allow.

    Distinct from the 404 a non-member gets: the caller *is* a member (so they
    already know the thread exists), they simply lack the role. Naming the rule is
    safe because the caller can already read the member list and their own role.
    """

    return ApiError(
        status_code=403,
        code=ErrorCode.FORBIDDEN,
        message="You do not have permission to do that in this group.",
    )


def _member_not_found() -> ApiError:
    return ApiError(
        status_code=404,
        code=ErrorCode.NOT_FOUND,
        message="That person is not in this conversation.",
    )


def _cannot_add_member() -> ApiError:
    """422 for a member who cannot be added.

    An unknown id, a self id and an id that is not an accepted connection all
    collapse to one shape, so the endpoint cannot be used to test whether an
    arbitrary account exists or is connected to the caller.
    """

    return ApiError(
        status_code=422,
        code=ErrorCode.VALIDATION_ERROR,
        message="Some of the people you selected cannot be added.",
        details=[
            error_detail(
                "member_ids", "Add people you are connected to.", "value_error"
            )
        ],
    )


def _resolve_group_image(
    session: Session, viewer: User, media_id: uuid.UUID | None
) -> uuid.UUID | None:
    """Validate a requested group avatar and return the id to store, or ``None``.

    The asset must belong to the caller **and** be an image. A group avatar is
    never a video or a document, so this is stricter than a message attachment.
    Both failures collapse to :func:`_attachment_not_allowed`.
    """

    if media_id is None:
        return None
    asset = session.scalar(
        select(MediaAsset).where(
            MediaAsset.id == media_id,
            MediaAsset.owner_id == viewer.id,
        )
    )
    if asset is None:
        raise _attachment_not_allowed()
    kind = asset.kind.value if isinstance(asset.kind, MediaKind) else str(asset.kind)
    if kind != MediaKind.IMAGE.value:
        raise _attachment_not_allowed()
    return media_id


def _log_membership(
    session: Session,
    conversation_id: uuid.UUID,
    *,
    actor_id: uuid.UUID | None,
    subject_id: uuid.UUID | None,
    kind: str,
    role: str | None,
) -> ConversationMemberEvent:
    """Stage one membership-history row. The caller commits with its transaction."""

    event = ConversationMemberEvent(
        conversation_id=conversation_id,
        actor_id=actor_id,
        subject_id=subject_id,
        kind=kind,
        role=role,
    )
    session.add(event)
    return event


def _emit_group_notification(
    session: Session,
    *,
    recipient_id: uuid.UUID,
    actor_id: uuid.UUID,
    conversation_id: uuid.UUID,
    title: str,
    body: str | None = None,
) -> None:
    """Stage a **system** notification about a group change. Caller commits.

    Uses ``NotificationType.SYSTEM`` deliberately: the enum's CHECK is a closed
    registry (§13.1), and a membership change is precisely a "system" event with
    an actor. ``target_type='conversation'`` gives the client its deep link.
    Emitted only on a branch that changed state, so a repeat cannot duplicate it.
    """

    from app.models.enums import NotificationType
    from app.services.notifications import emit as emit_notification

    emit_notification(
        session,
        recipient_id=recipient_id,
        notification_type=NotificationType.SYSTEM,
        actor_id=actor_id,
        target_type="conversation",
        target_id=conversation_id,
        title=title,
        body=body,
        data={"conversation_id": str(conversation_id)},
    )


# --- Phase 38G: privacy helpers ----------------------------------------------
#
# Every signal below is gated **server-side** on the *subject's* own row in
# ``profile_privacy``. A missing row means the column default, exactly as
# ``_may_message`` reads ``allow_messages``.


def _privacy_flag(session: Session, user: User, flag: str, default: bool) -> bool:
    row = session.get(ProfilePrivacy, user.id)
    if row is None:
        return default
    return bool(getattr(row, flag, default))


def _read_receipts_visible(session: Session, user: User) -> bool:
    return _privacy_flag(session, user, "read_receipts_enabled", True)


def _typing_visible(session: Session, user: User) -> bool:
    return _privacy_flag(session, user, "typing_visible", True)


def _presence_visible(session: Session, user: User) -> bool:
    return _privacy_flag(session, user, "presence_visible", True)


def _last_seen_visible(session: Session, user: User) -> bool:
    return _privacy_flag(session, user, "last_seen_visible", False)


def read_receipts_visible(session: Session, user: User) -> bool:
    """Public wrapper used by :func:`mark_read` (kept a thin, named alias)."""

    return _read_receipts_visible(session, user)


def _member_read(
    session: Session, member: ConversationMember, viewer: User
) -> ConversationMemberRead:
    """One member row for the group info screen, with server-derived presence.

    Presence is included **only** when the *subject's* own ``presence_visible``
    permits it — the check is against the member being described, never the
    viewer — so hiding presence on a client changes nothing. A hidden member
    reports ``online=None`` rather than ``False``, so the client never renders a
    private person as offline.
    """

    from app.services import presence

    subject_user = member.user
    online: bool | None = None
    last_seen: str | None = None
    if _presence_visible(session, subject_user):
        online = presence.is_online(subject_user.id)
        if _last_seen_visible(session, subject_user):
            last_seen = presence.last_seen_at(subject_user.id)
    return ConversationMemberRead(
        user=_summary(subject_user, session),
        role=_role_value(member),
        joined_at=member.joined_at.isoformat(),
        online=online,
        last_seen_at=last_seen,
    )


def list_members(
    session: Session, viewer: User, raw_id: str
) -> ConversationMembersResponse:
    """``GET /conversations/{id}/members`` — the member list with roles.

    Members only (``_find_member``). Ordered deterministically (who joined first),
    so the screen is stable. Each row carries the member's role and, when the
    member's own privacy allows it, their presence.
    """

    conversation, _ = _find_member(session, viewer, raw_id)
    return ConversationMembersResponse(
        items=[
            _member_read(session, member, viewer)
            for member in _sorted_members(conversation)
        ]
    )


def list_member_events(
    session: Session, viewer: User, raw_id: str
) -> list[MemberEventRead]:
    """``GET /conversations/{id}/history`` — the membership log, oldest first.

    Members only. The log is append-only and carries no message content, so
    showing it to any member leaks nothing beyond what the member list shows.
    """

    conversation, _ = _find_member(session, viewer, raw_id)
    rows = list(
        session.scalars(
            select(ConversationMemberEvent)
            .options(
                selectinload(ConversationMemberEvent.actor),
                selectinload(ConversationMemberEvent.subject),
            )
            .where(ConversationMemberEvent.conversation_id == conversation.id)
            .order_by(
                ConversationMemberEvent.created_at,
                ConversationMemberEvent.id,
            )
        )
    )
    return [
        MemberEventRead(
            id=str(row.id),
            kind=row.kind,
            actor=_summary(row.actor, session) if row.actor is not None else None,
            subject=(
                _summary(row.subject, session) if row.subject is not None else None
            ),
            role=row.role,
            created_at=row.created_at.isoformat(),
        )
        for row in rows
    ]


def _load_users(session: Session, ids: list[uuid.UUID]) -> dict[uuid.UUID, User]:
    if not ids:
        return {}
    return {
        user.id: user
        for user in session.scalars(select(User).where(User.id.in_(ids)))
    }


def _validate_invitees(
    session: Session, viewer: User, member_ids: list[uuid.UUID]
) -> list[User]:
    """Every member the caller may add: real, not self, an accepted connection.

    A single refusal for all three failure modes (see :func:`_cannot_add_member`),
    and the ``allow_messages`` check is folded in for the same reason
    ``_may_message`` folds it: a person who turned messages off must not be
    draggable into a group they would then be messaged in.
    """

    unique = list(dict.fromkeys(member_ids))
    if not unique:
        raise _cannot_add_member()
    users = _load_users(session, unique)
    resolved: list[User] = []
    for member_id in unique:
        target = users.get(member_id)
        if target is None or target.id == viewer.id:
            raise _cannot_add_member()
        if not _may_message(session, viewer, target):
            raise _cannot_add_member()
        resolved.append(target)
    return resolved


def _reload_conversation(session: Session, conversation_id: uuid.UUID) -> Conversation:
    """Re-read a conversation with its members (and each member's user) loaded.

    The write paths add/remove membership rows and then need the read model, so
    they must see the committed set — not a stale relationship cache.
    """

    session.expire_all()
    conversation = session.scalar(
        select(Conversation)
        .options(
            selectinload(Conversation.members).selectinload(ConversationMember.user)
        )
        .where(Conversation.id == conversation_id)
    )
    assert conversation is not None  # just committed; the id cannot vanish
    return conversation


def create_group(
    session: Session, viewer: User, payload: GroupCreate
) -> ConversationRead:
    """``POST /groups`` — create a group with the caller as its owner.

    **There is no reuse arm** — unlike a direct thread, a group is not identified
    by its participants, so two POSTs are two groups. The creator is always the
    authenticated caller and always the ``owner``; the requested members are
    validated (real, connected, non-self) before anything is written, and the whole
    insert is one transaction so a failure leaves no partial group.

    Notifications and realtime events are published **after** the commit: an added
    member's inbox row and their ``conversation.member_added`` event must describe
    a group that exists.
    """

    image_id = _resolve_group_image(session, viewer, payload.image_media_id)
    invitees = _validate_invitees(session, viewer, payload.member_ids)

    conversation = Conversation(
        created_by=viewer.id,
        kind=ConversationKind.GROUP,
        title=payload.title,
        description=payload.description,
        image_media_id=image_id,
        direct_key=None,  # a group has no sorted-pair identity
    )
    session.add(conversation)
    session.flush()  # the members need the id

    session.add(
        ConversationMember(
            conversation_id=conversation.id,
            user_id=viewer.id,
            role=ConversationRole.OWNER,
        )
    )
    _log_membership(
        session,
        conversation.id,
        actor_id=viewer.id,
        subject_id=viewer.id,
        kind="added",
        role=ConversationRole.OWNER.value,
    )
    for invitee in invitees:
        session.add(
            ConversationMember(
                conversation_id=conversation.id,
                user_id=invitee.id,
                role=ConversationRole.MEMBER,
            )
        )
        _log_membership(
            session,
            conversation.id,
            actor_id=viewer.id,
            subject_id=invitee.id,
            kind="added",
            role=ConversationRole.MEMBER.value,
        )
        _emit_group_notification(
            session,
            recipient_id=invitee.id,
            actor_id=viewer.id,
            conversation_id=conversation.id,
            title=f"{viewer.name} added you to {payload.title}",
            body="Open the group to see the members and messages.",
        )

    session.commit()

    reloaded = _reload_conversation(session, conversation.id)

    # After the commit only, for the reasons realtime/messaging_events documents.
    for invitee in invitees:
        messaging_events.conversation_member_changed(
            recipient_user_id=str(invitee.id),
            conversation_id=str(conversation.id),
            member_user_id=str(invitee.id),
            actor_user_id=str(viewer.id),
            added=True,
        )
    return conversation_reads(session, [reloaded], viewer)[0]


def _require_manager(conversation: Conversation, member: ConversationMember) -> None:
    """Raise 403 unless the caller's role may manage the group."""

    if _role_of(member) not in _GROUP_MANAGE_ROLES:
        raise _not_permitted()


def _require_group(conversation: Conversation) -> None:
    if (
        conversation.kind
        if isinstance(conversation.kind, ConversationKind)
        else ConversationKind(str(conversation.kind))
    ) is not ConversationKind.GROUP:
        raise _not_a_group()


def update_group(
    session: Session, viewer: User, raw_id: str, payload: GroupUpdate
) -> ConversationRead:
    """``PATCH /conversations/{id}`` — change a group's information.

    Owner or admin only (``_GROUP_INFO_ROLES``). A field that is omitted is left
    untouched; ``clear_image`` removes the avatar. The change is one transaction;
    the ``conversation.updated`` event goes to every member **after** the commit.
    """

    conversation, member = _find_member(session, viewer, raw_id)
    _require_group(conversation)
    if _role_of(member) not in _GROUP_INFO_ROLES:
        raise _not_permitted()

    changed = False
    if payload.title is not None:
        conversation.title = payload.title
        changed = True
    if payload.description is not None:
        conversation.description = payload.description or None
        changed = True
    if payload.clear_image:
        conversation.image_media_id = None
        changed = True
    elif payload.image_media_id is not None:
        conversation.image_media_id = _resolve_group_image(
            session, viewer, payload.image_media_id
        )
        changed = True

    if not changed:
        return conversation_reads(session, [conversation], viewer)[0]

    session.add(conversation)
    session.commit()

    recipients = _other_recipients(conversation, viewer)
    has_image = conversation.image_media_id is not None
    for recipient in recipients:
        messaging_events.conversation_updated(
            recipient_user_id=str(recipient),
            conversation_id=str(conversation.id),
            title=conversation.title,
            description=conversation.description,
            has_image=has_image,
            actor_user_id=str(viewer.id),
        )
    reloaded = _reload_conversation(session, conversation.id)
    return conversation_reads(session, [reloaded], viewer)[0]


def add_members(
    session: Session, viewer: User, raw_id: str, payload: MembersAdd
) -> ConversationMembersResponse:
    """``POST /conversations/{id}/members`` — add people to a group.

    Owner or admin only. Every candidate is validated (real, connected, non-self)
    and an existing member is skipped rather than duplicated. No-op when nobody
    new is added — no event, no notification, so a retry is silent.
    """

    conversation, member = _find_member(session, viewer, raw_id)
    _require_group(conversation)
    _require_manager(conversation, member)

    candidates = _validate_invitees(session, viewer, payload.member_ids)
    present = {m.user_id for m in conversation.members}
    fresh = [user for user in candidates if user.id not in present]
    if not fresh:
        return list_members(session, viewer, raw_id)

    for new_member in fresh:
        session.add(
            ConversationMember(
                conversation_id=conversation.id,
                user_id=new_member.id,
                role=ConversationRole.MEMBER,
            )
        )
        _log_membership(
            session,
            conversation.id,
            actor_id=viewer.id,
            subject_id=new_member.id,
            kind="added",
            role=ConversationRole.MEMBER.value,
        )
        _emit_group_notification(
            session,
            recipient_id=new_member.id,
            actor_id=viewer.id,
            conversation_id=conversation.id,
            title=f"{viewer.name} added you to {conversation.title}",
            body="Open the group to see the members and messages.",
        )

    session.commit()

    # Audience: every member of the now-larger group. Each added member is named
    # to each recipient, so an existing member's list refreshes and the added
    # member's own inbox learns the group exists. `_reload_conversation` reads the
    # committed set, not a stale relationship cache.
    reloaded = _reload_conversation(session, conversation.id)
    audience = [m.user_id for m in reloaded.members]
    for new_member in fresh:
        for recipient in audience:
            if recipient == new_member.id:
                continue
            messaging_events.conversation_member_changed(
                recipient_user_id=str(recipient),
                conversation_id=str(conversation.id),
                member_user_id=str(new_member.id),
                actor_user_id=str(viewer.id),
                added=True,
            )
    return list_members(session, viewer, raw_id)


def _find_target(
    conversation: Conversation, user_id: uuid.UUID
) -> ConversationMember:
    for m in conversation.members:
        if m.user_id == user_id:
            return m
    raise _member_not_found()


def remove_member(
    session: Session, viewer: User, raw_id: str, user_id: uuid.UUID
) -> ConversationMembersResponse:
    """``DELETE /conversations/{id}/members/{user_id}`` — remove a member.

    Owner or admin, with two hard rules that keep a group governable:

    * **The owner cannot be removed here.** Ownership moves through the transfer
      route, so a group can never be left ownerless by an admin evicting them.
    * **An admin cannot remove another admin.** Only the owner may, so two admins
      cannot unseat each other.

    Removing a member is one transaction. The removed person is told (a
    notification and a ``conversation.member_removed`` event) **after** the commit;
    their own membership row is gone, so they read no further messages.
    """

    conversation, member = _find_member(session, viewer, raw_id)
    _require_group(conversation)
    _require_manager(conversation, member)
    if user_id == viewer.id:
        # Leaving is its own endpoint; removing yourself through the removal path
        # would skip the ownership hand-back leave performs.
        raise _not_permitted()

    target = _find_target(conversation, user_id)
    target_role = _role_of(target)
    if target_role is ConversationRole.OWNER:
        raise _not_permitted()
    if (
        target_role is ConversationRole.ADMIN
        and _role_of(member) is not ConversationRole.OWNER
    ):
        raise _not_permitted()

    session.delete(target)
    _log_membership(
        session,
        conversation.id,
        actor_id=viewer.id,
        subject_id=user_id,
        kind="removed",
        role=target_role.value,
    )
    _emit_group_notification(
        session,
        recipient_id=user_id,
        actor_id=viewer.id,
        conversation_id=conversation.id,
        title=f"You were removed from {conversation.title}",
    )
    session.commit()

    reloaded = _reload_conversation(session, conversation.id)
    for remaining in reloaded.members:
        messaging_events.conversation_member_changed(
            recipient_user_id=str(remaining.user_id),
            conversation_id=str(conversation.id),
            member_user_id=str(user_id),
            actor_user_id=str(viewer.id),
            added=False,
        )
    # The removed person still gets the event so their open thread closes cleanly.
    messaging_events.conversation_member_changed(
        recipient_user_id=str(user_id),
        conversation_id=str(conversation.id),
        member_user_id=str(user_id),
        actor_user_id=str(viewer.id),
        added=False,
    )
    return list_members(session, viewer, raw_id)


def leave_group(session: Session, viewer: User, raw_id: str) -> None:
    """``POST /conversations/{id}/leave`` — the caller steps out of a group.

    If the caller is the **last** member, the group (and its messages) is deleted
    — an empty group is not a group. Otherwise their membership row is removed and,
    **if they were the owner**, ownership is handed to the earliest-joined admin if
    one exists, else the earliest-joined remaining member, so a group is never left
    without an owner.
    """

    conversation, member = _find_member(session, viewer, raw_id)
    _require_group(conversation)

    remaining = [
        m for m in _sorted_members(conversation) if m.user_id != viewer.id
    ]
    was_owner = _role_of(member) is ConversationRole.OWNER
    member_role_value = _role_value(member)
    session.delete(member)

    if not remaining:
        # Last one out: delete the whole conversation. Cascades remove messages,
        # pins, reactions, membership-log rows and the members themselves.
        session.delete(conversation)
        session.commit()
        return

    heir: ConversationMember | None = None
    if was_owner:
        admins = [m for m in remaining if _role_of(m) is ConversationRole.ADMIN]
        heir = (admins or remaining)[0]
        heir.role = ConversationRole.OWNER
        session.add(heir)
        _log_membership(
            session,
            conversation.id,
            actor_id=viewer.id,
            subject_id=heir.user_id,
            kind="role_changed",
            role=ConversationRole.OWNER.value,
        )
        _emit_group_notification(
            session,
            recipient_id=heir.user_id,
            actor_id=viewer.id,
            conversation_id=conversation.id,
            title=f"You are now the owner of {conversation.title}",
        )

    _log_membership(
        session,
        conversation.id,
        actor_id=viewer.id,
        subject_id=viewer.id,
        kind="left",
        role=member_role_value,
    )
    session.commit()

    reloaded = _reload_conversation(session, conversation.id)
    for other in reloaded.members:
        messaging_events.conversation_member_left(
            recipient_user_id=str(other.user_id),
            conversation_id=str(conversation.id),
            member_user_id=str(viewer.id),
        )
        if heir is not None and other.user_id == heir.user_id:
            messaging_events.conversation_updated(
                recipient_user_id=str(other.user_id),
                conversation_id=str(conversation.id),
                title=conversation.title,
                description=conversation.description,
                has_image=conversation.image_media_id is not None,
                actor_user_id=str(viewer.id),
            )


def set_member_role(
    session: Session, viewer: User, raw_id: str, user_id: uuid.UUID, role: str
) -> ConversationMembersResponse:
    """``PATCH /conversations/{id}/members/{user_id}`` — promote or demote.

    **Only the owner** may change a role. The owner cannot demote themselves (that
    is what transfer is for). ``role`` is validated to ``admin``/``member`` by the
    schema, so ``owner`` can never arrive here. A no-op role change emits nothing.
    """

    conversation, member = _find_member(session, viewer, raw_id)
    _require_group(conversation)
    if _role_of(member) is not ConversationRole.OWNER:
        raise _not_permitted()
    if user_id == viewer.id:
        raise _not_permitted()

    target = _find_target(conversation, user_id)
    if _role_of(target).value == role:
        return list_members(session, viewer, raw_id)

    target.role = ConversationRole(role)
    session.add(target)
    _log_membership(
        session,
        conversation.id,
        actor_id=viewer.id,
        subject_id=user_id,
        kind="role_changed",
        role=role,
    )
    label = "an admin" if role == ConversationRole.ADMIN.value else "a member"
    _emit_group_notification(
        session,
        recipient_id=user_id,
        actor_id=viewer.id,
        conversation_id=conversation.id,
        title=f"You are now {label} of {conversation.title}",
    )
    session.commit()

    reloaded = _reload_conversation(session, conversation.id)
    for other in reloaded.members:
        messaging_events.conversation_member_role_changed(
            recipient_user_id=str(other.user_id),
            conversation_id=str(conversation.id),
            member_user_id=str(user_id),
            actor_user_id=str(viewer.id),
            role=role,
        )
    return list_members(session, viewer, raw_id)


def transfer_ownership(
    session: Session, viewer: User, raw_id: str, user_id: uuid.UUID
) -> ConversationMembersResponse:
    """``POST /conversations/{id}/transfer`` — hand ownership to a member.

    Only the current owner may. The target becomes ``owner`` and the caller becomes
    ``admin`` (they stay in the group unless they then choose to leave). One
    transaction, so the group has exactly one owner before and after.
    """

    conversation, member = _find_member(session, viewer, raw_id)
    _require_group(conversation)
    if _role_of(member) is not ConversationRole.OWNER:
        raise _not_permitted()
    if user_id == viewer.id:
        raise _not_permitted()

    target = _find_target(conversation, user_id)
    target.role = ConversationRole.OWNER
    member.role = ConversationRole.ADMIN
    session.add_all([target, member])
    _log_membership(
        session,
        conversation.id,
        actor_id=viewer.id,
        subject_id=user_id,
        kind="role_changed",
        role=ConversationRole.OWNER.value,
    )
    _log_membership(
        session,
        conversation.id,
        actor_id=viewer.id,
        subject_id=viewer.id,
        kind="role_changed",
        role=ConversationRole.ADMIN.value,
    )
    _emit_group_notification(
        session,
        recipient_id=user_id,
        actor_id=viewer.id,
        conversation_id=conversation.id,
        title=f"You are now the owner of {conversation.title}",
    )
    session.commit()

    reloaded = _reload_conversation(session, conversation.id)
    for other in reloaded.members:
        messaging_events.conversation_ownership_transferred(
            recipient_user_id=str(other.user_id),
            conversation_id=str(conversation.id),
            new_owner_user_id=str(user_id),
            previous_owner_user_id=str(viewer.id),
        )
    return list_members(session, viewer, raw_id)


# --- Phase 38G: delivery, typing, presence -----------------------------------


def mark_delivered(
    session: Session, viewer: User, raw_id: str, message_id: uuid.UUID
) -> None:
    """``POST /conversations/{id}/delivered`` — advance the caller's delivered pointer.

    This is the middle state of the lifecycle: **sent** is the server persisting
    the message (``send``), **delivered** is *this* member's authenticated client
    acknowledging it, and **read** is the separate read pointer. The write is
    monotonic, exactly like ``mark_read`` — a stale client re-acknowledging an old
    message must not move the pointer backwards — and a repeat that does not move
    it emits no event, so a reconnect storm produces no event storm.

    The event goes to the **sender only**, after the commit, and only when the
    pointer actually advanced.
    """

    conversation, member = _find_member(session, viewer, raw_id)
    message = session.get(Message, message_id)
    if message is None or message.conversation_id != conversation.id:
        raise _message_not_found()

    if member.delivered_message_id is not None:
        current = session.get(Message, member.delivered_message_id)
        if current is not None and (
            current.created_at,
            current.id,
        ) >= (message.created_at, message.id):
            return  # already delivered this far, or further

    member.delivered_message_id = message.id
    session.add(member)
    session.commit()

    if message.sender_id != viewer.id:
        messaging_events.message_delivered(
            recipient_user_id=str(message.sender_id),
            conversation_id=str(conversation.id),
            message_id=str(message.id),
            delivered_to_user_id=str(viewer.id),
            delivered_at=datetime.now(UTC).isoformat(),
        )


def relay_typing(
    session: Session, viewer: User, raw_id: str, typing: bool
) -> None:
    """``POST /conversations/{id}/typing`` — relay an ephemeral typing signal.

    Membership is the only requirement (``_find_member``), so any member may signal
    in a group or a direct thread. The signal is **never persisted** — it is
    published to the other members and forgotten. The typer's own ``typing_visible``
    preference gates it: an account that hid typing publishes nothing, and the
    client's own debounce bounds how often this endpoint is called.
    """

    conversation, _ = _find_member(session, viewer, raw_id)
    if not _typing_visible(session, viewer):
        return
    for recipient in _other_recipients(conversation, viewer):
        messaging_events.typing(
            recipient_user_id=str(recipient),
            conversation_id=str(conversation.id),
            typer_user_id=str(viewer.id),
            started=typing,
        )


def _presence_audience(session: Session, user_id: uuid.UUID) -> list[uuid.UUID]:
    """Everyone who shares at least one conversation with ``user_id``.

    The audience a presence change is allowed to reach — the people who can
    already message this account. One ``DISTINCT`` query over the membership
    table, so a single connect/disconnect is a bounded fan-out, never a broadcast.
    """

    mine = select(ConversationMember.conversation_id).where(
        ConversationMember.user_id == user_id
    )
    rows = session.execute(
        select(ConversationMember.user_id)
        .where(
            ConversationMember.conversation_id.in_(mine),
            ConversationMember.user_id != user_id,
        )
        .distinct()
    )
    return [row[0] for row in rows]


def notify_presence_change(session: Session, user: User, online: bool) -> None:
    """Publish a presence transition to the people entitled to see it.

    Honours the subject's own ``presence_visible`` (nothing is sent when it is
    off) and ``last_seen_visible`` (the timestamp is omitted, not blanked, when the
    account hides it). Called by the WebSocket layer after it updates the presence
    store; kept here so the audience query lives beside the other membership rules.
    """

    if not _presence_visible(session, user):
        return
    from app.services import presence

    last_seen = (
        presence.last_seen_at(user.id) if _last_seen_visible(session, user) else None
    )
    for recipient in _presence_audience(session, user.id):
        messaging_events.presence_changed(
            recipient_user_id=str(recipient),
            subject_user_id=str(user.id),
            online=online,
            last_seen_at=last_seen,
        )
