"""Phase 38G — durable incoming and missed call notifications.

Revision ID: 006_phase_38g_call_notifications
Revises: 005_phase_38eg_groups_realtime
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa

revision = "006_phase_38g_call_notifications"
down_revision = "005_phase_38eg_groups_realtime"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


VALUES = (
    "connection_request",
    "connection_accepted",
    "message",
    "incoming_call",
    "missed_call",
    "system",
    "application_submitted",
    "application_withdrawn",
    "application_shortlisted",
    "application_interview",
    "application_selected",
    "application_rejected",
)


def upgrade() -> None:
    op.drop_constraint(
        op.f("ck_notifications_notification_type"),
        "notifications",
        type_="check",
    )
    op.create_check_constraint(
        op.f("ck_notifications_notification_type"),
        "notifications",
        "type IN (" + ", ".join(f"'{value}'" for value in VALUES) + ")",
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("ck_notifications_notification_type"),
        "notifications",
        type_="check",
    )
    op.create_check_constraint(
        op.f("ck_notifications_notification_type"),
        "notifications",
        "type IN ('connection_request', 'connection_accepted', 'message', 'system', "
        "'application_submitted', 'application_withdrawn', "
        "'application_shortlisted', 'application_interview', "
        "'application_selected', 'application_rejected')",
    )
