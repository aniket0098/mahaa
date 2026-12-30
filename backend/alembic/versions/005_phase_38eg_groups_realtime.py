"""Phase 38E + 38G — group conversations and realtime reliability.

Revision ID: 005_phase_38eg_groups_realtime
Revises: 004_phase_38cd_advanced_messaging
Create Date: 2026-12-30 00:00:00.000000

Every change is **additive and nullable or defaulted**, so existing rows and the
whole of the earlier schema are untouched:

* ``conversations.kind`` (``direct``/``group``, default ``direct``), ``title``,
  ``description``, ``image_media_id`` — a group is the same conversation model
  with a NULL ``direct_key`` and a name. Two CHECK constraints make ``kind``
  trustworthy: a group must have a title, and ``kind = 'direct'`` must agree with
  ``direct_key IS NOT NULL``.
* ``conversation_members.role`` (``owner``/``admin``/``member``, default
  ``member``) — the server-authoritative group role.
* ``conversation_members.delivered_message_id`` — the **delivered** pointer (38G).
* ``conversation_member_events`` — an append-only membership audit for a group.
* ``profile_privacy`` — four communication-visibility flags enforced server-side.

``downgrade`` reverses all of it in reverse dependency order.
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "005_phase_38eg_groups_realtime"
down_revision = "004_phase_38cd_advanced_messaging"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # --- 38E: conversations --------------------------------------------------
    op.add_column(
        "conversations",
        sa.Column(
            "kind",
            sa.Enum(
                "direct",
                "group",
                name="conversation_kind",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
            server_default="direct",
        ),
    )
    op.add_column(
        "conversations", sa.Column("title", sa.String(length=120), nullable=True)
    )
    op.add_column(
        "conversations", sa.Column("description", sa.Text(), nullable=True)
    )
    op.add_column(
        "conversations",
        sa.Column("image_media_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_check_constraint(
        "group_requires_title",
        "conversations",
        "kind <> 'group' OR (title IS NOT NULL AND length(btrim(title)) > 0)",
    )
    op.create_check_constraint(
        "direct_key_matches_kind",
        "conversations",
        "(kind = 'direct') = (direct_key IS NOT NULL)",
    )

    # --- 38E: membership roles + 38G: delivered pointer ----------------------
    op.add_column(
        "conversation_members",
        sa.Column(
            "role",
            sa.Enum(
                "owner",
                "admin",
                "member",
                name="conversation_role",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
            server_default="member",
        ),
    )
    op.add_column(
        "conversation_members",
        sa.Column(
            "delivered_message_id", postgresql.UUID(as_uuid=True), nullable=True
        ),
    )

    # --- 38E: membership history ---------------------------------------------
    op.create_table(
        "conversation_member_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("conversation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("subject_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "kind IN ('added', 'removed', 'left', 'role_changed')",
            name="ck_conversation_member_events_kind_is_known",
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["conversations.id"],
            name="fk_conversation_member_events_conversation_id_conversations",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["actor_id"],
            ["users.id"],
            name="fk_conversation_member_events_actor_id_users",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["subject_id"],
            ["users.id"],
            name="fk_conversation_member_events_subject_id_users",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_conversation_member_events"),
    )
    op.create_index(
        "ix_conversation_member_events_conversation_id_created_at_id",
        "conversation_member_events",
        ["conversation_id", "created_at", "id"],
    )

    # --- 38G: communication privacy ------------------------------------------
    op.add_column(
        "profile_privacy",
        sa.Column(
            "read_receipts_enabled",
            sa.Boolean(),
            nullable=False,
            server_default="true",
        ),
    )
    op.add_column(
        "profile_privacy",
        sa.Column(
            "presence_visible", sa.Boolean(), nullable=False, server_default="true"
        ),
    )
    op.add_column(
        "profile_privacy",
        sa.Column(
            "typing_visible", sa.Boolean(), nullable=False, server_default="true"
        ),
    )
    op.add_column(
        "profile_privacy",
        sa.Column(
            "last_seen_visible", sa.Boolean(), nullable=False, server_default="false"
        ),
    )


def downgrade() -> None:
    op.drop_column("profile_privacy", "last_seen_visible")
    op.drop_column("profile_privacy", "typing_visible")
    op.drop_column("profile_privacy", "presence_visible")
    op.drop_column("profile_privacy", "read_receipts_enabled")

    op.drop_index(
        "ix_conversation_member_events_conversation_id_created_at_id",
        table_name="conversation_member_events",
    )
    op.drop_table("conversation_member_events")

    op.drop_column("conversation_members", "delivered_message_id")
    op.drop_column("conversation_members", "role")

    op.drop_constraint(
        "ck_conversations_direct_key_matches_kind", "conversations", type_="check"
    )
    op.drop_constraint(
        "ck_conversations_group_requires_title", "conversations", type_="check"
    )
    op.drop_column("conversations", "image_media_id")
    op.drop_column("conversations", "description")
    op.drop_column("conversations", "title")
    op.drop_column("conversations", "kind")
