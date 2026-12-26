"""Phase 36: applications table

Revision ID: 001_phase_36_applications
Revises: b2c3d4e5f6a7_phase_26b_saved_items_unique
Create Date: 2026-12-24 00:00:00.000000

"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from app.models.enums import pg_enum, ApplicationStatus

# revision identifiers, used by Alembic.
revision = "001_phase_36_applications"
down_revision = "b2c3d4e5f6a7_phase_26b_saved_items_unique"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "applications",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "applicant_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "opportunity_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column("cover_letter", sa.Text(), nullable=True),
        sa.Column(
            "applied_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("withdrawn_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "status",
            pg_enum(ApplicationStatus, "application_status"),
            server_default=ApplicationStatus.SUBMITTED.value,
            nullable=False,
        ),
        sa.Column("recruiter_notes", sa.Text(), nullable=True),
        sa.Column("interview_date", sa.Date(), nullable=True),
        sa.Column("interview_feedback", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["applicant_id"],
            ["users.id"],
            name="fk_applications_applicant_id_users",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["opportunity_id"],
            ["opportunities.id"],
            name="fk_applications_opportunity_id_opportunities",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="applications_pkey"),
        sa.UniqueConstraint(
            "applicant_id",
            "opportunity_id",
            name="uq_applications_candidate_opportunity",
        ),
    )
    op.create_index(
        "ix_applications_status", "applications", ["status"], unique=False
    )
    op.create_index(
        "ix_applications_applicant", "applications", ["applicant_id"], unique=False
    )
    op.create_index(
        "ix_applications_opportunity",
        "applications",
        ["opportunity_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_applications_opportunity", table_name="applications")
    op.drop_index("ix_applications_applicant", table_name="applications")
    op.drop_index("ix_applications_status", table_name="applications")
    op.drop_table("applications")
    op.execute("DROP TYPE IF EXISTS application_status")