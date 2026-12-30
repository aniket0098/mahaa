"""Messaging read and write models — the wire shapes for §7.3's seven endpoints.

**No mobile module exists yet.** §7.1 records that there is no
``src/api/messages.ts`` or ``conversations.ts``, and both messages screens are
`StageScreen` notices, so there is no TypeScript type to mirror field-for-field.
These shapes are therefore derived from the *specification* alone (§7.3, §7.4,
§14.6) and are written to be the thing a Phase 10 mobile module binds to.

Three shape decisions worth stating, because each one is a place a reasonable
implementer could have gone differently:

**``body`` is nullable, and null means deleted.** The column is ``NOT NULL`` and a
soft-deleted row keeps its slot (§14.6), so the read model cannot simply stop
including the message — that would make it jump position in a thread somebody is
reading. Instead the deleted message comes back as a tombstone: ``body`` is null
and ``deleted_at`` is set. Those two are equivalent by construction, so there is no
separate ``is_deleted`` flag that could fall out of step with them.

**``sender`` is the project's existing ``UserSummary``** — the same minimal shape
``GET /users/lookup`` returns. A message is the most exposed object in the product,
so it carries a name, a handle and a role and nothing else: no email, no phone, no
headline, nothing the owner's ``profile_privacy`` governs. There is no schema field
that could leak, which is stronger than remembering to redact.

**Pagination is keyset, and the envelope is deliberately new.** §17 requires keyset
for "endpoints that will grow without bound — messages, notifications, call
history, conversations", but V1 has only the offset and ``FastApiPage`` envelopes
and neither fits. So this adds the third: ``{items, next_cursor, has_more}``, where
the cursor is opaque and encodes the sort key. It is not a renamed ``Page`` —
``Page`` promises a real ``total`` count, which is exactly what keyset avoids
computing.

**There is no ``sender_id`` on any write model.** A client cannot set who sent a
message because there is no field to set, and ``extra="forbid"`` turns an attempt
into a 422 rather than a silently ignored key.
"""

from __future__ import annotations

import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.users import UserSummary

#: The longest a single message may be. A chat bubble that cannot hold an
#: interview link and two sentences is not a chat bubble, and an unbounded column
#: would let one request carry megabytes.
MESSAGE_BODY_MAX = 4000

#: Whitespace-only bodies are refused rather than stored. Without this, `"   "` is
#: a valid string of length 3 and renders as an empty bubble forever.
_NO_CONTENT_MESSAGE = "A message cannot be empty."

#: The fixed reaction set — Phase 38D. A curated whitelist rather than "any emoji":
#: it is bounded, renders identically on every device, and cannot carry arbitrary
#: text into a reaction slot. The schema and the service both enforce it; a value
#: outside this tuple is a 422, never stored. Kept deliberately small so the picker
#: is one row.
ALLOWED_REACTIONS: tuple[str, ...] = ("👍", "❤️", "😂", "😮", "😢", "🙌")

#: How much of a quoted original a reply reference carries. Long enough to identify
#: the message, short enough that a reply to a paragraph stays one line in the
#: bubble. The server truncates; the client never slices server text.
REPLY_PREVIEW_MAX = 140



class ConversationCreate(BaseModel):
    """``POST /conversations`` — body is exactly ``{user_id}``.

    The internal id of the other participant, which is what ``/users/lookup``
    returns. The service decides whether the pair may have a conversation at all.
    """

    model_config = ConfigDict(extra="forbid")

    user_id: uuid.UUID


#: The longest a group name may be. Long enough for a project or cohort name,
#: short enough to render as one line in a list row.
GROUP_NAME_MAX = 120
#: The longest a group description may be. A short paragraph, not a document.
GROUP_DESCRIPTION_MAX = 500
#: How many members a single group-creation or add-members call may carry. Bounds
#: one request's work and keeps the participant picker a plausible size.
GROUP_MEMBERS_MAX = 100


class GroupCreate(BaseModel):
    """``POST /groups`` — Phase 38E. The creator comes from the JWT, never here.

    ``member_ids`` are the internal user ids chosen in the participant picker.
    The service proves each one is a real, connected, non-self account and refuses
    an unknown or unauthorized id — a client cannot inject a stranger into a group.
    Duplicates are collapsed server-side rather than trusted to the client.
    """

    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=GROUP_NAME_MAX)
    description: str | None = Field(default=None, max_length=GROUP_DESCRIPTION_MAX)
    #: An optional avatar — an already-uploaded ``media_assets`` row owned by the
    #: creator. Validated in the service exactly like a message attachment.
    image_media_id: uuid.UUID | None = None
    #: The other initial members. At least one, so an empty "group" cannot exist;
    #: the creator is always added implicitly as the owner.
    member_ids: list[uuid.UUID] = Field(min_length=1, max_length=GROUP_MEMBERS_MAX)

    @field_validator("title")
    @classmethod
    def _title_is_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("A group needs a name.")
        return value.strip()

    @model_validator(mode="after")
    def _no_duplicate_members(self) -> "GroupCreate":
        # A duplicate id is not an error a person made deliberately, so it is
        # collapsed rather than refused — but the same id twice must never create
        # two membership rows.
        seen: set[uuid.UUID] = set()
        unique: list[uuid.UUID] = []
        for member_id in self.member_ids:
            if member_id in seen:
                continue
            seen.add(member_id)
            unique.append(member_id)
        self.member_ids = unique
        return self


class GroupUpdate(BaseModel):
    """``PATCH /conversations/{id}`` — a group's mutable information.

    Every field is optional, and an omitted field is left untouched. There is no
    ``kind`` and no role here: changing a thread's kind is not an operation, and a
    role change goes through its own endpoint so it can be authorised distinctly.
    """

    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=GROUP_NAME_MAX)
    description: str | None = Field(default=None, max_length=GROUP_DESCRIPTION_MAX)
    #: Set to an asset id to replace the avatar, or ``clear_image=True`` to remove
    #: it. Both are explicit so "leave it alone" (neither) is distinguishable.
    image_media_id: uuid.UUID | None = None
    clear_image: bool = False

    @field_validator("title")
    @classmethod
    def _title_is_not_blank(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("A group needs a name.")
        return value.strip() if value is not None else None


class MembersAdd(BaseModel):
    """``POST /conversations/{id}/members`` — Phase 38E. Adds to a group."""

    model_config = ConfigDict(extra="forbid")

    member_ids: list[uuid.UUID] = Field(min_length=1, max_length=GROUP_MEMBERS_MAX)


class MemberRoleUpdate(BaseModel):
    """``PATCH /conversations/{id}/members/{user_id}`` — promote or demote.

    The role is the only field, validated to the three known values. The server
    refuses ``owner`` here — ownership moves through the dedicated transfer route
    so there is exactly one way to change it.
    """

    model_config = ConfigDict(extra="forbid")

    role: str = Field(min_length=1, max_length=20)

    @field_validator("role")
    @classmethod
    def _role_is_known(cls, value: str) -> str:
        if value not in ("admin", "member"):
            raise ValueError("Choose admin or member.")
        return value


class OwnershipTransferRequest(BaseModel):
    """``POST /conversations/{id}/transfer`` — body is exactly ``{user_id}``.

    The member who becomes the new owner. The current owner is the JWT subject and
    is never named here.
    """

    model_config = ConfigDict(extra="forbid")

    user_id: uuid.UUID


class MarkDeliveredRequest(BaseModel):
    """``POST /conversations/{id}/delivered`` — Phase 38G.

    Body is exactly ``{message_id}``: the newest message this client has received.
    Mirrors ``MarkReadRequest`` — "delivered up to a point" needs a point.
    """

    model_config = ConfigDict(extra="forbid")

    message_id: uuid.UUID


class TypingSignalRequest(BaseModel):
    """``POST /conversations/{id}/typing`` — Phase 38G.

    Body is exactly ``{typing: bool}``: ``true`` announces "started typing",
    ``false`` announces "stopped". The signal is **never persisted** — it is
    relayed to the other members and forgotten. The sender is the JWT subject, so
    there is no user field to forge.
    """

    model_config = ConfigDict(extra="forbid")

    typing: bool


class MessageAttachment(BaseModel):
    """A photo or video attached to a message — the metadata a member may see.

    Mirrors :class:`app.schemas.media.MediaRead` field-for-field, because a message
    attachment *is* a media asset: the client joins ``served_at`` onto its base and
    fetches the bytes through the same authenticated ``GET /media/{id}`` route a post
    image uses. It carries no ``owner_id`` and no storage detail — §14.11 keeps both
    server-side, and there is nothing here to leak.
    """

    model_config = ConfigDict(extra="forbid")

    id: str
    #: ``image`` or ``video`` — the two kinds a message may carry. A ``document`` is
    #: private and owner-only (§11.5) and never appears attached to a message.
    kind: str
    mime_type: str
    #: Server-derived for images (§11.3); ``None`` for video, which this build does
    #: not decode.
    width: int | None
    height: int | None
    size_bytes: int
    #: The relative path the client joins onto its base, e.g. ``/api/v1/media/<id>``.
    served_at: str


class MessageCreate(BaseModel):
    """``POST /conversations/{id}/messages``.

    There is no ``sender_id``, and ``extra="forbid"`` is what turns a client that
    tries to supply one into a 422 instead of an impersonation.

    **A message carries text, an attachment, or both.** ``body`` and ``media_id`` are
    each optional, but at least one must be present: an empty text *and* no attachment
    is the blank bubble this schema has always refused, so the pair is validated
    together rather than either field alone. A photo with no caption is a real message
    (``body`` null, ``media_id`` set); a text message is the long-standing shape
    (``body`` set, ``media_id`` absent).

    **Phase 38D adds two relationships, both self-referential ids.** Neither carries
    an author, a timestamp or any content — the server reads the stored row they name
    and re-derives everything. ``reply_to_message_id`` must be a message in the *same*
    conversation the caller belongs to; ``forward_of_message_id`` is a legacy field
    kept for completeness but the forward endpoint is the supported path (it copies
    the source in one transaction and cannot race a create).
    """

    model_config = ConfigDict(extra="forbid")

    body: str | None = Field(default=None, max_length=MESSAGE_BODY_MAX)
    #: The id of an already-uploaded ``media_assets`` row this message attaches. The
    #: asset must belong to the caller and be an image or a video — both enforced in
    #: the service, because ownership and kind are facts about a row, not about the
    #: request.
    media_id: uuid.UUID | None = None
    #: The sender's own idempotency key (§18). Optional, and absent means "do not
    #: bother": ordinary messages carry a NULL here, and PostgreSQL treats NULLs as
    #: distinct, so keyed and unkeyed messages never collide.
    client_message_id: str | None = Field(
        default=None, min_length=1, max_length=100
    )
    #: Phase 38D — the message this one answers. Validated in the service: it must
    #: be a live message in the same conversation, or the request is refused.
    reply_to_message_id: uuid.UUID | None = None

    @field_validator("body")
    @classmethod
    def _body_is_not_blank_when_present(cls, value: str | None) -> str | None:
        """Whitespace-only is never stored; ``None`` means "no text" and is allowed.

        A present-but-blank body is refused here rather than coerced to ``None``, so a
        client that sends ``"   "`` alongside a photo gets the same answer it always
        did for a text message, instead of a silently-dropped caption.
        """
        if value is not None and not value.strip():
            raise ValueError(_NO_CONTENT_MESSAGE)
        return value

    @model_validator(mode="after")
    def _has_some_content(self) -> "MessageCreate":
        """At least one of a real body or an attachment must be present."""
        if self.body is None and self.media_id is None:
            raise ValueError(_NO_CONTENT_MESSAGE)
        return self


class ReactionCreate(BaseModel):
    """``POST /messages/{id}/reactions`` — body is exactly ``{emoji}``.

    The emoji is validated against :data:`ALLOWED_REACTIONS` here **and** in the
    service. The schema check gives a clean 422 for a bad value; the service check
    is the authority, because a value could still reach the service from a future
    internal caller that bypassed the request model.
    """

    model_config = ConfigDict(extra="forbid")

    emoji: str = Field(min_length=1, max_length=16)

    @field_validator("emoji")
    @classmethod
    def _emoji_is_supported(cls, value: str) -> str:
        if value not in ALLOWED_REACTIONS:
            raise ValueError("That reaction is not supported.")
        return value


class ReactionSummary(BaseModel):
    """One grouped reaction on a message: the emoji, how many, and whether the
    caller is one of them.

    Grouped rather than a flat list of ``(user, emoji)`` rows because that is
    exactly what the bubble renders and what the client can act on: tapping the
    chip toggles *the caller's own* reaction for that emoji, which is the only row
    the caller may change.
    """

    emoji: str
    count: int
    #: True when the authenticated caller has this reaction on this message. The
    #: server decides it from the caller's own row, never from the request.
    reacted: bool


class ReplyReference(BaseModel):
    """The message a reply quotes, flattened to what a reply bubble shows.

    Deliberately **not** a nested :class:`MessageRead`: a full nested message would
    recurse (a reply to a reply), and a preview needs only the sender, a short body
    and whether there is an attachment. ``body`` is ``None`` for a tombstone, and
    ``deleted`` says so explicitly, so the client renders "original message
    unavailable" from a server fact rather than guessing from an empty string.
    """

    message_id: str
    sender: UserSummary
    #: The quoted text, truncated by the server, or ``None`` when the original is a
    #: tombstone or was media-only.
    body: str | None
    has_media: bool
    deleted: bool


class ForwardRequest(BaseModel):
    """``POST /messages/{id}/forward`` — body is exactly ``{conversation_id}``.

    ``conversation_id`` is the **target** thread the caller is a member of. The
    source is named in the path; the server proves membership in both and copies
    the source content, so a client cannot forward content into a thread it has no
    business reaching.
    """

    model_config = ConfigDict(extra="forbid")

    conversation_id: uuid.UUID


class PinRequest(BaseModel):
    """``POST``/``DELETE /conversations/{id}/pins`` — body is ``{message_id}``."""

    model_config = ConfigDict(extra="forbid")

    message_id: uuid.UUID


class MessageUpdate(BaseModel):
    """``PATCH /messages/{message_id}`` — the new text, and nothing else.

    There is no ``sender_id``, no ``conversation_id`` and no ``edited_at``: the
    server derives all three from the stored row and the authenticated caller.
    ``extra="forbid"`` turns a client that tries to supply them into a 422
    instead of a privilege escalation, exactly as ``MessageCreate`` does.
    """

    model_config = ConfigDict(extra="forbid")

    body: str = Field(min_length=1, max_length=MESSAGE_BODY_MAX)

    @field_validator("body")
    @classmethod
    def _body_is_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError(_NO_CONTENT_MESSAGE)
        return value


class MarkReadRequest(BaseModel):
    """``POST /conversations/{id}/read`` — body is exactly ``{message_id}``.

    "Mark read up to a point" needs a point, so the id is required rather than
    optional. Sending null would have to mean "mark everything", which is a
    different operation and would need its own name.
    """

    model_config = ConfigDict(extra="forbid")

    message_id: uuid.UUID


class MessageRead(BaseModel):
    """One message, as a member of the conversation sees it."""

    id: str
    conversation_id: str
    sender: UserSummary
    #: Null when the message has no text — a photo or video with no caption, or the
    #: tombstone of a soft delete (in which case ``deleted_at`` is set too).
    body: str | None
    client_message_id: str | None
    created_at: str
    edited_at: str | None
    deleted_at: str | None
    #: The attached photo or video, when the message carries one. ``None`` for a
    #: text-only message, and ``None`` for a tombstone: a deleted message reveals
    #: neither its text nor its attachment.
    media: MessageAttachment | None = None
    #: Phase 38D — the message this one replies to, or ``None``. Carried on both a
    #: live and a tombstoned reply so the reply context survives the reply's own
    #: deletion; ``reply_to.deleted`` says whether the *original* is still readable.
    reply_to: ReplyReference | None = None
    #: Phase 38D — grouped reactions, most-reacted first. Empty on a tombstone: a
    #: deleted message carries no reactions forward (the server nulls it entirely).
    reactions: list[ReactionSummary] = Field(default_factory=list)
    #: Phase 38D — true when this message was produced by forwarding another. An
    #: honest indicator only; it never exposes the source conversation.
    forwarded: bool = False


class PinnedMessageRead(BaseModel):
    """One pinned message — the message itself plus who pinned it and when.

    Defined **after** :class:`MessageRead` so the nested forward reference resolves
    at model-build time without a ``model_rebuild`` call.
    """

    message: MessageRead
    pinned_by: UserSummary
    pinned_at: str


class ConversationMemberRead(BaseModel):
    """One member of a conversation, with their server-authoritative role — 38E.

    Distinct from a bare :class:`UserSummary` because a group's member list needs
    the role and the join time, and both are server facts the client renders but
    never decides. ``role`` is one of ``owner``/``admin``/``member``.
    """

    user: UserSummary
    role: str
    joined_at: str
    #: Phase 38G — whether this member currently has a live socket (server-derived
    #: presence, honouring the member's own ``presence_visible``). ``None`` when the
    #: caller may not see it (privacy) rather than ``False``, so the client never
    #: renders a hidden person as offline.
    online: bool | None = None
    #: Phase 38G — the last-seen instant, or ``None`` when hidden by privacy.
    last_seen_at: str | None = None


class MemberEventRead(BaseModel):
    """One membership-history row for the group info screen — Phase 38E."""

    id: str
    kind: str
    actor: UserSummary | None
    subject: UserSummary | None
    role: str | None
    created_at: str


class ConversationMembersResponse(BaseModel):
    """``GET /conversations/{id}/members`` — the member list and roles."""

    items: list[ConversationMemberRead]


class ConversationRead(BaseModel):
    """One conversation, including the caller's own view of it."""

    id: str
    created_by: str
    created_at: str
    last_message_at: str | None
    last_message: MessageRead | None
    members: list[UserSummary]
    #: Messages after the caller's read pointer that the caller did **not** send.
    #: The caller's own messages never count: you cannot unread what you just
    #: wrote, so counting them would show the sender their thread as unread.
    unread_count: int
    #: The caller's own membership flags, echoed from §14.6. V1 has no route that
    #: changes them; they are here so the stored state is visible rather than
    #: invisible, and they are the caller's own rows so there is nothing to leak.
    muted: bool
    archived: bool
    #: Phase 38E — ``direct`` or ``group``. The client switches on this to decide
    #: whether to show a group name/avatar or the other participant. Defaulted so an
    #: older cached response or fixture stays a valid ``ConversationRead``.
    kind: str = "direct"
    #: Phase 38E — a group's name/description/avatar. ``None`` for a direct thread.
    #: ``image_url`` is a served path resolved through ``media.avatar_url_for``.
    title: str | None = None
    description: str | None = None
    image_url: str | None = None
    #: Phase 38E — the **caller's own** role in the conversation. The client uses it
    #: only to decide which controls to offer; every action is re-checked on the
    #: server. ``member`` on a direct thread.
    my_role: str = "member"
    #: Phase 38G — how many of the *other* members have delivered the last message.
    #: Only meaningful on a group, where a message is delivered per participant; the
    #: client renders it as an aggregate rather than pretending everyone has read.
    delivered_count: int = 0
    #: Phase 38G — the total number of *other* members (the denominator for a group's
    #: delivery/read aggregate).
    other_member_count: int = 0


class ConversationPage(BaseModel):
    """Keyset page of conversations — see the module docstring for why this shape."""

    items: list[ConversationRead]
    #: Opaque. Pass it back as ``cursor``. Null when there is nothing older.
    next_cursor: str | None
    has_more: bool


class MessagePage(BaseModel):
    """Keyset page of messages, always **oldest → newest within the page**.

    Ascending inside a page is what a thread renders; the cursor walks *backwards*
    through history, so a page is fetched newest-first from the database and
    reversed before it is returned. Getting that order wrong shows a conversation
    upside down, which is why it is stated here, in the service, and in the test.
    """

    items: list[MessageRead]
    #: Opaque. Pass it back as ``cursor``. Null when there is nothing older.
    next_cursor: str | None
    has_more: bool
