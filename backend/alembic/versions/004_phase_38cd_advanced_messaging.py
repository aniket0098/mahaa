"""Phase 38C/38D — advanced messaging: reactions, replies, forwards, pins, search.

Revision ID: 004_phase_38cd_advanced_messaging
Revises: 003_phase_37d_profile_ecosystem
Create Date: 2026-12-30 00:00:00.000000

Five additive changes, each nullable or a brand-new object, so existing rows and
every earlier phase's schema are untouched:

* ``messages.reply_to_message_id`` — a **self-referential** foreign key,
  ``ondelete=SET NULL``. A reply that outlives its original (the original is
  deleted) keeps its slot with a null pointer, which the read model reports as
  "original unavailable" rather than deleting the reply too.
* ``messages.forwarded_from_message_id`` — the same self-FK shape, set on a
  forwarded copy so the reader can show an honest "Forwarded" label. ``SET NULL``
  for the same reason.
* ``message_reactions`` — one row per ``(message, user, emoji)``, with a UNIQUE
  constraint that **is** the "one reaction per user per message per emoji" rule.
  Both foreign keys CASCADE: a reaction has no meaning without its message.
* ``pinned_messages`` — one row per ``(conversation, message)``, UNIQUE so pinning
  is idempotent. ``pinned_by`` is RESTRICT (attribution); conversation and message
  are CASCADE.
* a ``pg_trgm`` GIN index on ``messages.body`` so the new server-side search
  (``ILIKE '%…%'``) is an index scan rather than a full table walk in a long thread.

Reversible: ``downgrade`` drops the index and the two tables and the two columns,
in reverse dependency order. The ``pg_trgm`` extension is created with
``IF NOT EXISTS`` and deliberately **not** dropped — other objects may rely on it,
and dropping an extension is not this migration's to decide.
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "004_phase_38cd_advanced_messaging"
down_revision = "003_phase_37d_profile_ecosystem"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Self-referential reply / forward pointers. Nullable and SET NULL, so no
    # existing message changes and no reply is ever cascaded away.
    op.add_column(
        "messages",
        sa.Column(
            "reply_to_message_id", postgresql.UUID(as_uuid=True), nullable=True
        ),
    )
    op.add_column(
        "messages",
        sa.Column(
            "forwarded_from_message_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
    )
    op.create_foreign_key(
        "fk_messages_reply_to_message_id_messages",
        "messages",
        "messages",
        ["reply_to_message_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_foreign_key(
        "fk_messages_forwarded_from_message_id_messages",
        "messages",
        "messages",
        ["forwarded_from_message_id"],
        ["id"],
        ondelete="SET NULL",
    )

    op.create_table(
        "message_reactions",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("message_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("emoji", sa.String(length=16), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["message_id"],
            ["messages.id"],
            name="fk_message_reactions_message_id_messages",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_message_reactions_user_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_message_reactions"),
        sa.UniqueConstraint(
            "message_id",
            "user_id",
            "emoji",
            name="uq_message_reactions_message_id_user_id_emoji",
        ),
        sa.Comment("One emoji one member placed on one message (Phase 38D)."),
    )
    op.create_index(
        "ix_message_reactions_message_id",
        "message_reactions",
        ["message_id"],
        unique=False,
    )

    op.create_table(
        "pinned_messages",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("conversation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("message_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("pinned_by", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "pinned_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["conversations.id"],
            name="fk_pinned_messages_conversation_id_conversations",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["message_id"],
            ["messages.id"],
            name="fk_pinned_messages_message_id_messages",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["pinned_by"],
            ["users.id"],
            name="fk_pinned_messages_pinned_by_users",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_pinned_messages"),
        sa.UniqueConstraint(
            "conversation_id",
            "message_id",
            name="uq_pinned_messages_conversation_id_message_id",
        ),
        sa.Comment("A message pinned in a conversation (Phase 38D)."),
    )
    op.create_index(
        "ix_pinned_messages_conversation_id_pinned_at",
        "pinned_messages",
        ["conversation_id", "pinned_at"],
        unique=False,
    )

    # Trigram index for the server-side search. `pg_trgm` is required for the
    # `gin_trgm_ops` operator class; `IF NOT EXISTS` keeps this idempotent on a
    # database that already has it.
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.create_index(
        "ix_messages_body_trgm",
        "messages",
        ["body"],
        unique=False,
        postgresql_using="gin",
        postgresql_ops={"body": "gin_trgm_ops"},
    )


def downgrade() -> None:
    op.drop_index("ix_messages_body_trgm", table_name="messages")
    op.drop_index(
        "ix_pinned_messages_conversation_id_pinned_at", table_name="pinned_messages"
    )
    op.drop_table("pinned_messages")
    op.drop_index("ix_message_reactions_message_id", table_name="message_reactions")
    op.drop_table("message_reactions")
    op.drop_constraint(
        "fk_messages_forwarded_from_message_id_messages",
        "messages",
        type_="foreignkey",
    )
    op.drop_constraint(
        "fk_messages_reply_to_message_id_messages", "messages", type_="foreignkey"
    )
    op.drop_column("messages", "forwarded_from_message_id")
    op.drop_column("messages", "reply_to_message_id")

