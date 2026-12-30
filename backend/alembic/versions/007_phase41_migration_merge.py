"""Merge the application and lecture migration branches.

Revision ID: 007_phase41_migration_merge
Revises: 006_phase_38g_call_notifications, p27_lectures_social_uploads
"""

from __future__ import annotations

from alembic import op

revision = "007_phase41_migration_merge"
down_revision = (
    "006_phase_38g_call_notifications",
    "p27_lectures_social_uploads",
)
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
