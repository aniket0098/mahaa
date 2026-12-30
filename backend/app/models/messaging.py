"""``conversations``, ``conversation_members`` and ``messages`` — the messaging domain.

Three tables, exactly as §14.6 specifies them. The design decisions that are not
obvious from the column list, and why each one is here:

**``direct_key`` is the 1:1 guarantee.** ``min:max`` of the two participants'
internal ids, UNIQUE. A conversation is then uniquely determined by *who* rather
than by a "does one already exist?" check, which is what makes two simultaneous
``POST /conversations`` for the same pair safe without a serialisable transaction.
It is NULLABLE, so a future group conversation (more than two members, no sorted
pair) does not need a migration — the unique index simply does not apply to it.

**There is no ``sender`` on a conversation and no ``conversation_id`` on a user.**
Both are the join table's job. That is why ``conversation_members`` is not a
convenience: it is where read state lives, and where a group conversation would
get its third participant for free.

**Two foreign keys are deliberately absent.**

* ``messages.media_id`` has no FK because ``media_assets`` does not exist until the
  media phase. Phase 1 set the same precedent with ``users.avatar_media_id``, and
  the reason is identical: a constraint may not reference a table that is not there
  yet. The media phase adds the table and the FK in one migration.
* ``conversation_members.last_read_message_id`` and
  ``conversations.last_message_id`` have no FK either. A foreign key from a
  conversation to a message inside that same conversation is circular, and
  ``last_read_message_id`` legitimately outlives the message it points at when a
  conversation is deleted along with its messages. Both are validated in the
  service layer, which is where "this message really is in this conversation" is
  already known.

**``sender_id`` is RESTRICT, not CASCADE.** Deleting an account must never silently
delete a conversation somebody else is still reading. The cost is that an account
with messages cannot be hard-deleted, which is the correct trade: §13.4 treats
deletion as a soft pause, and the account-delete route in Phase 3 is a separate
decision this domain does not get to make.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, CreatedAtMixin, UUIDPrimaryKeyMixin
from app.models.enums import ConversationKind, ConversationRole, pg_enum


class Conversation(UUIDPrimaryKeyMixin, CreatedAtMixin, Base):
    """One 1:1 thread in V1; a group is the same row with a NULL ``direct_key``."""

    __tablename__ = "conversations"
    __table_args__ = (
        # Phase 38E — a group must have a name; a direct thread must not have a
        # ``direct_key`` of NULL and a group must. The two constraints are what
        # make "kind" trustworthy: a row cannot claim to be a group with no title,
        # and a direct thread cannot lose its pair identity.
        CheckConstraint(
            "kind <> 'group' OR (title IS NOT NULL AND length(btrim(title)) > 0)",
            name="group_requires_title",
        ),
        CheckConstraint(
            "(kind = 'direct') = (direct_key IS NOT NULL)",
            name="direct_key_matches_kind",
        ),
        {"comment": "One thread. direct_key makes it 1:1 in V1; NULL allows groups."},
    )

    #: Who opened it. RESTRICT: a conversation whose creator row vanished would be
    #: an orphan nobody can name or clean up.
    created_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    #: Phase 38E — ``direct`` or ``group``. Defaulted so every pre-existing 1:1
    #: row is correct without a backfill; ``server_default`` is the string the
    #: CHECK constraint compares against.
    kind: Mapped[ConversationKind] = mapped_column(
        pg_enum(ConversationKind, "conversation_kind"),
        nullable=False,
        server_default=ConversationKind.DIRECT.value,
        default=ConversationKind.DIRECT,
    )
    #: Phase 38E — a group's name. NULL for a direct thread (the client shows the
    #: other participant instead). The CHECK above forbids a group without one.
    title: Mapped[str | None] = mapped_column(String(120), nullable=True)
    #: Phase 38E — a group's description. Optional always.
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    #: Phase 38E — a group's avatar, a ``media_assets`` row owned by the creator.
    #: No FK, exactly like ``messages.media_id``: the media phase owns the table
    #: and authorises reads through ``media.serve``.
    image_media_id: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True), nullable=True
    )
    last_message_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    #: Denormalised "most recent activity" pointer, so the list is one indexed scan
    #: rather than a correlated MAX over every conversation the caller is in.
    last_message_id: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True), nullable=True
    )
    #: ``min:max`` of the two participants' ids. UNIQUE is the 1:1 guarantee.
    #: 36 + 1 + 36 characters, so String(73) is exact rather than generous.
    direct_key: Mapped[str | None] = mapped_column(
        String(73), nullable=True, unique=True
    )

    members: Mapped[list["ConversationMember"]] = relationship(
        back_populates="conversation", cascade="all, delete-orphan"
    )
    messages: Mapped[list["Message"]] = relationship(
        back_populates="conversation", cascade="all, delete-orphan"
    )


#: The list index, declared after the class because ``DESC NULLS LAST`` has to be
#: built from the mapped attribute. ?14.6 asks for exactly this ordering, and
#: ``NULLS LAST`` puts a conversation with no messages yet at the end of the list
#: rather than at the top, where a NULL would otherwise sort first in PostgreSQL.
#:
#: Built as a real expression rather than ``text("(col) DESC NULLS LAST")`` for two
#: reasons. SQLAlchemy renders the element, so the parens cannot be got wrong ?
#: ``((col DESC NULLS LAST))`` is a PostgreSQL parse error, because ordering
#: modifiers belong outside a parenthesised expression. And a ``text()`` element
#: does not compare equal to the expression Alembic reflects back out of the
#: database, so ``alembic check`` would report permanent phantom drift.
Index(
    "ix_conversations_last_message_at",
    Conversation.last_message_at.desc().nullslast(),
)


class ConversationMember(Base):
    """One participant's place in a conversation, and their read pointer.

    The composite primary key ``(conversation_id, user_id)`` *is* the membership
    rule: a duplicate join is a primary-key violation, so the database stops it
    even when two requests race.
    """

    __tablename__ = "conversation_members"

    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    #: Phase 38E — ``owner`` / ``admin`` / ``member``. Server-authoritative; the
    #: default is ``member`` so an ordinary join and every pre-existing row are
    #: correct without a backfill. The creator of a group is written ``owner``.
    role: Mapped[ConversationRole] = mapped_column(
        pg_enum(ConversationRole, "conversation_role"),
        nullable=False,
        server_default=ConversationRole.MEMBER.value,
        default=ConversationRole.MEMBER,
    )
    #: A pointer, not a per-message boolean (§7.4): a read receipt is one row
    #: update rather than N. No FK — see the module docstring.
    last_read_message_id: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True), nullable=True
    )
    #: Phase 38G — the *delivered* pointer, the mirror of ``last_read_message_id``
    #: one step earlier in the lifecycle. It advances when this member's
    #: authenticated client acknowledges receipt (a socket reconnect, opening the
    #: thread, or a poll), which is what lets a sender distinguish **sent**
    #: (server persisted) from **delivered** (a recipient client saw it). It may
    #: lag ``last_read_message_id`` and is monotonic. No FK, for the same reason
    #: the read pointer has none.
    delivered_message_id: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True), nullable=True
    )
    #: Stored per §14.6. V1 has no route that changes them; they are the caller's
    #: own state, so they are safe to echo back in a read model.
    muted: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="false", default=False
    )
    archived: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="false", default=False
    )

    conversation: Mapped["Conversation"] = relationship(back_populates="members")
    user: Mapped["User"] = relationship()  # noqa: F821

    __table_args__ = (
        # The reverse of the primary key, and the one the list endpoint needs:
        # "every conversation I am in", which the PK alone cannot serve.
        Index(
            "ix_conversation_members_user_id_conversation_id",
            "user_id",
            "conversation_id",
        ),
    )



class Message(UUIDPrimaryKeyMixin, CreatedAtMixin, Base):
    """One message.

    ``body`` is NOT NULL and cannot be empty, and a soft-deleted row **keeps its
    slot**: ``DELETE /messages/{id}`` stamps ``deleted_at`` and the read model
    returns a tombstone, so the message neither jumps position nor vanishes from a
    thread somebody is reading.
    """

    __tablename__ = "messages"
    __table_args__ = (
        # §18: the client's own key makes a retried send safe. Three NULL
        # client_message_ids are three distinct rows, because PostgreSQL treats
        # NULLs as distinct in a unique index — which is what lets ordinary
        # messages coexist alongside keyed ones.
        UniqueConstraint(
            "conversation_id",
            "sender_id",
            "client_message_id",
            name="uq_messages_conversation_id_sender_id_client_message_id",
        ),
        # The pagination index. ``(conversation_id, created_at, id)`` is exactly the
        # keyset's sort key (§7.4), so paging a thread is an index walk, not a sort.
        Index(
            "ix_messages_conversation_id_created_at_id",
            "conversation_id",
            "created_at",
            "id",
        ),
    )

    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False
    )
    #: Always ``current_user.id``. Never taken from a request body.
    sender_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    body: Mapped[str] = mapped_column(Text, nullable=False)
    #: No FK: the media phase owns this column and the table it would point at.
    media_id: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True), nullable=True
    )
    client_message_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    #: Phase 38D — a self-referential pointer to the message this one answers.
    #: ``SET NULL`` on delete: removing the original must not delete the reply.
    #: The read model resolves it to a short reference, or reports it as
    #: "original unavailable" when the pointer has been cleared or the target is a
    #: tombstone. It is a real foreign key rather than a client-side id so the
    #: relationship is preserved across paging, reconnect and a device change.
    reply_to_message_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("messages.id", ondelete="SET NULL"), nullable=True
    )
    #: Phase 38D — set when this row was created by forwarding another message.
    #: ``SET NULL`` so the forwarded copy outlives the original; the read model
    #: only needs to know *that* it is a forward (the honest indicator), never to
    #: re-resolve the source. NULL means "not a forward".
    forwarded_from_message_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("messages.id", ondelete="SET NULL"), nullable=True
    )
    #: Present so a future edit has a place to live; V1 has no edit route, and the
    #: schema does not pretend otherwise by omitting it.
    edited_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    deleted_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )

    conversation: Mapped["Conversation"] = relationship(back_populates="messages")
    sender: Mapped["User"] = relationship(foreign_keys=[sender_id])  # noqa: F821


class MessageReaction(UUIDPrimaryKeyMixin, CreatedAtMixin, Base):
    """One emoji one member placed on one message — Phase 38D.

    The composite uniqueness ``(message_id, user_id, emoji)`` **is** the rule
    "one reaction per user per message per emoji": a duplicate tap is a
    primary-key-class violation the database stops even when two devices race,
    so the service can treat a lost race as "already reacted" rather than
    surfacing an integrity error to a person.

    Both foreign keys are **CASCADE**: a reaction has no meaning without its
    message, and a deleted account's reactions go with it. ``emoji`` is bounded
    to 16 characters — the reaction set is a fixed, curated whitelist enforced in
    the service, and a bounded column stops an oversized payload at the schema
    boundary too.
    """

    __tablename__ = "message_reactions"
    __table_args__ = (
        UniqueConstraint(
            "message_id",
            "user_id",
            "emoji",
            name="uq_message_reactions_message_id_user_id_emoji",
        ),
        # The read path is "every reaction on these messages", so the message id
        # leads. The unique constraint above already covers it as a prefix, but a
        # named single-column index is what the query plan names and what the
        # downgrade drops explicitly.
        Index("ix_message_reactions_message_id", "message_id"),
    )

    message_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("messages.id", ondelete="CASCADE"), nullable=False
    )
    #: Always ``current_user.id``. Never taken from a request body.
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    emoji: Mapped[str] = mapped_column(String(16), nullable=False)

    message: Mapped["Message"] = relationship()  # noqa: F821
    user: Mapped["User"] = relationship()  # noqa: F821


class PinnedMessage(UUIDPrimaryKeyMixin, CreatedAtMixin, Base):
    """One message pinned in one conversation — Phase 38D.

    ``(conversation_id, message_id)`` is UNIQUE, so pinning is idempotent: a
    second pin of the same message is the same row, not a second one.

    ``pinned_by`` is **RESTRICT**: the pin is an attribution, and an account that
    pinned something cannot be hard-deleted out from under the record. Both the
    conversation and the message it points at are **CASCADE**: a pin cannot
    outlive the conversation that holds it or the message it marks.

    The index is ``(conversation_id, pinned_at DESC)`` so "the pins for this
    thread, newest first" is an index walk — the only read the header banner and
    the pin list perform.
    """

    __tablename__ = "pinned_messages"
    __table_args__ = (
        UniqueConstraint(
            "conversation_id",
            "message_id",
            name="uq_pinned_messages_conversation_id_message_id",
        ),
        Index(
            "ix_pinned_messages_conversation_id_pinned_at",
            "conversation_id",
            "pinned_at",
        ),
    )

    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False
    )
    message_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("messages.id", ondelete="CASCADE"), nullable=False
    )
    pinned_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    pinned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    message: Mapped["Message"] = relationship()  # noqa: F821
    pinned_by_user: Mapped["User"] = relationship(foreign_keys=[pinned_by])  # noqa: F821


class ConversationMemberEvent(UUIDPrimaryKeyMixin, CreatedAtMixin, Base):
    """One membership change in a group conversation — Phase 38E.

    An **append-only audit** of who did what: ``added``, ``removed``, ``left``,
    ``role_changed``. The current membership lives in ``conversation_members``
    (the composite PK *is* the rule); this table records *history* — "Alex added
    Priya", "Sam was promoted to admin" — which the group info screen shows and
    which a dispute needs after the fact.

    ``actor_id`` is **SET NULL** so the log outlives an account that was removed
    from the platform: the event still says *that* somebody was added, even once
    the person who added them is gone. ``conversation_id`` is CASCADE — a log for a
    conversation that no longer exists has nowhere to be shown. ``subject_id`` is
    the member the event is about and is also SET NULL for the same reason.

    The index is ``(conversation_id, created_at, id)`` — the only read is "this
    group's history, oldest first", which is an index walk.
    """

    __tablename__ = "conversation_member_events"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('added', 'removed', 'left', 'role_changed')",
            name="kind_is_known",
        ),
        Index(
            "ix_conversation_member_events_conversation_id_created_at_id",
            "conversation_id",
            "created_at",
            "id",
        ),
        {"comment": "Append-only membership history for a group (Phase 38E)."},
    )

    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False
    )
    #: Who performed the change. SET NULL so the log survives an account removal.
    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    #: The member the change is about. SET NULL for the same reason.
    subject_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    #: ``added`` | ``removed`` | ``left`` | ``role_changed`` — CHECK-constrained.
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    #: The new role on a ``role_changed`` event, or the role the subject held when
    #: they were added/removed. Free text (bounded) rather than an enum column
    #: because it is an audit snapshot, not a live permission.
    role: Mapped[str | None] = mapped_column(String(20), nullable=True)

    actor: Mapped["User | None"] = relationship(foreign_keys=[actor_id])  # noqa: F821
    subject: Mapped["User | None"] = relationship(foreign_keys=[subject_id])  # noqa: F821


