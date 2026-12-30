"""Phase 37D: profile ecosystem — cover images, awards, languages

Revision ID: 003_phase_37d_profile_ecosystem
Revises: 002_phase_36c_application_lifecycle
Create Date: 2026-12-29 00:00:00.000000

"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "003_phase_37d_profile_ecosystem"
down_revision = "002_phase_36c_application_lifecycle"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "user_cover_images",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "cover_media_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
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
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_user_cover_images_user_id_users",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["cover_media_id"],
            ["media_assets.id"],
            name="fk_user_cover_images_cover_media_id_media_assets",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("user_id", name="user_cover_images_pkey"),
        sa.Comment("One cover image per account. user_id is both PK and FK."),
    )

    op.create_table(
        "user_awards",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column(
            "issuing_organization",
            sa.String(length=200),
            nullable=False,
        ),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("award_date", sa.Date(), nullable=True),
        sa.Column("category", sa.String(length=50), nullable=False),
        sa.Column("credential_id", sa.String(length=120), nullable=True),
        sa.Column("verification_url", sa.String(length=2000), nullable=True),
        sa.Column(
            "supporting_document_media_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
        sa.Column(
            "visibility",
            sa.String(length=20),
            nullable=False,
            server_default="public",
        ),
        sa.Column(
            "verification_status",
            sa.String(length=20),
            nullable=False,
            server_default="unverified",
        ),
        sa.Column("verified_at", sa.Date(), nullable=True),
        sa.Column("verified_by", sa.String(length=200), nullable=True),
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
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_user_awards_user_id_users",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["supporting_document_media_id"],
            ["media_assets.id"],
            name="fk_user_awards_supporting_document_media_id_media_assets",
            ondelete="SET NULL",
        ),
        sa.CheckConstraint(
            "award_date IS NULL OR award_date <= CURRENT_DATE",
            name="user_awards_award_date_not_in_future",
        ),
        sa.PrimaryKeyConstraint("id", name="user_awards_pkey"),
        sa.Comment("Academic and professional honours received by one user."),
    )
    op.create_index(
        "ix_user_awards_user_id", "user_awards", ["user_id"], unique=False
    )

    op.create_table(
        "user_languages",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column("language", sa.String(length=100), nullable=False),
        sa.Column("proficiency", sa.String(length=40), nullable=False),
        sa.Column(
            "is_native",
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
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_user_languages_user_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="user_languages_pkey"),
        sa.Comment("Languages a user speaks, with proficiency and native flag."),
    )
    op.create_index(
        "ix_user_languages_user_id", "user_languages", ["user_id"], unique=False
    )
    op.create_unique_constraint(
        "uq_user_languages_user_id_language",
        "user_languages",
        ["user_id", "language"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "uq_user_languages_user_id_language", table_name="user_languages"
    )
    op.drop_index("ix_user_languages_user_id", table_name="user_languages")
    op.drop_table("user_languages")
    op.drop_index("ix_user_awards_user_id", table_name="user_awards")
    op.drop_table("user_awards")
    op.drop_table("user_cover_images")
