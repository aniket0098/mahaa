"""Unified lectures: upload sessions, social features, and lecture source fields.

Revision ID: phase_27_lectures_social_and_uploads
Revises: b2c3d4e5f6a7
Create Date: 2026-11-07

Additive only — no table or column is dropped, so existing course, lecture and
media records are preserved. Every new column is nullable so existing lectures
keep validating without a data migration.

New tables
----------
* ``lecture_uploads`` — resumable, chunked upload sessions for self-hosted
  videos (1 GB ceiling enforced at every layer).
* ``lecture_likes`` — one like per (user, lecture).
* ``lecture_comments`` — threaded comments (parent_id) with soft removal.
* ``lecture_views`` — watch history / progress anchor per (user, lecture).

Extended tables
---------------
``course_lectures`` gains source_type / provider / provider_video_id /
processing_status / language / difficulty / tags / thumbnail_media_id so one
lecture row can represent a YouTube embed, an external embed, or a MAHAJOB
hosted video behind a common interface.
"""

from __future__ import annotations

import uuid

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "p27_lectures_social_uploads"
down_revision = "b2c3d4e5f6a7"
branch_labels = None
depends_on = None


def _uuid() -> sa.Column:
    return sa.Column(
        "id",
        postgresql.UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )


def upgrade() -> None:
    # --- lecture_uploads -----------------------------------------------------
    op.create_table(
        "lecture_uploads",
        _uuid(),
        sa.Column(
            "owner_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "lecture_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("course_lectures.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("original_filename", sa.String(length=300), nullable=False),
        sa.Column("mime_type", sa.String(length=100), nullable=False),
        sa.Column("total_size", sa.BigInteger(), nullable=False),
        sa.Column("storage_key", sa.String(length=300), nullable=True),
        sa.Column(
            "status",
            sa.String(length=40),
            nullable=False,
            server_default="pending_upload",
        ),
        sa.Column("checksum", sa.String(length=128), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Index("ix_lecture_uploads_owner_id", "owner_id"),
        sa.Index("ix_lecture_uploads_status", "status"),
        sa.Index("ix_lecture_uploads_lecture_id", "lecture_id"),
    )

    # --- lecture_likes -------------------------------------------------------
    op.create_table(
        "lecture_likes",
        _uuid(),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "lecture_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("course_lectures.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.UniqueConstraint(
            "user_id", "lecture_id", name="uq_lecture_likes_user_id_lecture_id"
        ),
        sa.Index("ix_lecture_likes_lecture_id", "lecture_id"),
    )

    # --- lecture_comments ----------------------------------------------------
    op.create_table(
        "lecture_comments",
        _uuid(),
        sa.Column(
            "lecture_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("course_lectures.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "parent_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("lecture_comments.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column(
            "is_removed",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Index("ix_lecture_comments_lecture_id", "lecture_id", "created_at"),
        sa.Index("ix_lecture_comments_parent_id", "parent_id"),
    )

    # --- lecture_views -------------------------------------------------------
    op.create_table(
        "lecture_views",
        _uuid(),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "lecture_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("course_lectures.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("position_seconds", sa.Integer(), nullable=True),
        sa.Column(
            "completed",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column(
            "watched_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.UniqueConstraint(
            "user_id", "lecture_id", name="uq_lecture_views_user_id_lecture_id"
        ),
        sa.Index("ix_lecture_views_lecture_id", "lecture_id"),
    )

    # --- course_lectures: unified source fields ------------------------------
    op.add_column(
        "course_lectures",
        sa.Column("source_type", sa.String(length=40), nullable=True),
    )
    op.add_column(
        "course_lectures",
        sa.Column("provider", sa.String(length=80), nullable=True),
    )
    op.add_column(
        "course_lectures",
        sa.Column("provider_video_id", sa.String(length=200), nullable=True),
    )
    op.add_column(
        "course_lectures",
        sa.Column("processing_status", sa.String(length=40), nullable=True),
    )
    op.add_column(
        "course_lectures",
        sa.Column("language", sa.String(length=20), nullable=True),
    )
    op.add_column(
        "course_lectures",
        sa.Column("difficulty", sa.String(length=20), nullable=True),
    )
    op.add_column(
        "course_lectures",
        sa.Column(
            "tags", postgresql.ARRAY(sa.String(length=40)), nullable=True
        ),
    )
    op.add_column(
        "course_lectures",
        sa.Column(
            "thumbnail_media_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("media_assets.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )

    op.create_check_constraint(
        "ck_lecture_source_type",
        "course_lectures",
        "source_type IS NULL OR source_type IN ('self_hosted', 'youtube', 'external_embed')",
    )
    op.create_check_constraint(
        "ck_lecture_processing_status",
        "course_lectures",
        "processing_status IS NULL OR processing_status IN "
        "('pending_upload', 'uploading', 'uploaded', 'validating', 'processing', "
        "'generating_thumbnail', 'ready', 'failed', 'cancelled')",
    )
    op.create_check_constraint(
        "ck_lecture_youtube_requires_provider_id",
        "course_lectures",
        "source_type <> 'youtube' OR provider_video_id IS NOT NULL",
    )


def downgrade() -> None:
    op.drop_constraint("ck_lecture_youtube_requires_provider_id", "course_lectures")
    op.drop_constraint("ck_lecture_processing_status", "course_lectures")
    op.drop_constraint("ck_lecture_source_type", "course_lectures")
    op.drop_column("course_lectures", "thumbnail_media_id")
    op.drop_column("course_lectures", "tags")
    op.drop_column("course_lectures", "difficulty")
    op.drop_column("course_lectures", "language")
    op.drop_column("course_lectures", "processing_status")
    op.drop_column("course_lectures", "provider_video_id")
    op.drop_column("course_lectures", "provider")
    op.drop_column("course_lectures", "source_type")
    op.drop_table("lecture_views")
    op.drop_table("lecture_comments")
    op.drop_table("lecture_likes")
    op.drop_table("lecture_uploads")
