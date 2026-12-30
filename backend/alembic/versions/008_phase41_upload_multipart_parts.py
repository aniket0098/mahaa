"""Persist multipart upload provider ids and completed part metadata.

Revision ID: 008_phase41_upload_multipart_parts
Revises: 007_phase41_migration_merge
"""

from __future__ import annotations

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "008_phase41_upload_multipart_parts"
down_revision = "007_phase41_migration_merge"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "lecture_uploads",
        sa.Column("upload_id", sa.String(length=300), nullable=True),
    )
    op.add_column(
        "lecture_uploads",
        sa.Column(
            "multipart_parts",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("lecture_uploads", "multipart_parts")
    op.drop_column("lecture_uploads", "upload_id")
