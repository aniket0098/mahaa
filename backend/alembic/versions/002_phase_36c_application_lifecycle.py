"""Phase 36C: application lifecycle — history, notification types

Revision ID: 002_phase_36c_application_lifecycle
Revises: 001_phase_36_applications
Create Date: 2026-12-24 00:00:00.000000

"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from app.models.enums import pg_enum, ApplicationStatus, NotificationType

# revision identifiers, used by Alembic.
revision = "002_phase_36c_application_lifecycle"
down_revision = "001_phase_36_applications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "application_histories",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "application_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "changed_by_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "previous_status",
            pg_enum(ApplicationStatus, "application_status_history_previous"),
            nullable=True,
        ),
        sa.Column(
            "new_status",
            pg_enum(ApplicationStatus, "application_status_history_new"),
            nullable=False,
        ),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name="fk_application_histories_application_id_applications",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["changed_by_id"],
            ["users.id"],
            name="fk_application_histories_changed_by_id_users",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="application_histories_pkey"),
    )
    op.create_index(
        "ix_application_histories_application",
        "application_histories",
        ["application_id"],
        unique=False,
    )
    op.create_index(
        "ix_application_histories_created_at",
        "application_histories",
        ["created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_application_histories_created_at", table_name="application_histories")
    op.drop_index("ix_application_histories_application", table_name="application_histories")
    op.drop_table("application_histories")