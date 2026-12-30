"""``user_awards`` — academic and professional honours a user has received.

An award is distinct from an ``achievement``: an award carries a verification
URL, an optional supporting document, an issuing organisation, and a
verification status that is server-owned. Achievements are self-declared;
awards are claims the issuer can back.
"""

from __future__ import annotations

from datetime import date

from sqlalchemy import (
    CheckConstraint,
    Date,
    ForeignKey,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class UserAward(TimestampMixin, UUIDPrimaryKeyMixin, Base):
    """One award, owned by one user. A user has many awards."""

    __tablename__ = "user_awards"
    __table_args__ = (
        CheckConstraint(
            "award_date IS NULL OR award_date <= CURRENT_DATE",
            name="award_date_not_in_future",
        ),
        {
            "comment": "Academic and professional honours received by one user.",
        },
    )

    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    issuing_organization: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    award_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    category: Mapped[str] = mapped_column(String(50), nullable=False)
    credential_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    verification_url: Mapped[str | None] = mapped_column(String(2000), nullable=True)
    #: Points at ``media_assets.id``. SET NULL on asset deletion, matching
    #: ``users.avatar_media_id`` — a deleted document clears the pointer rather
    #: than deleting the award.
    supporting_document_media_id: Mapped[str | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("media_assets.id", ondelete="SET NULL"),
        nullable=True,
    )
    #: Server-owned visibility. Client can request public/private but the
    #: service enforces what is actually stored.
    visibility: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default="public", default="public"
    )
    #: Server-owned verification status. Never writable by the client.
    verification_status: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default="unverified", default="unverified"
    )
    #: Server-set when verification_status transitions to verified.
    verified_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    #: Identity of the verifying issuer (server-set).
    verified_by: Mapped[str | None] = mapped_column(String(200), nullable=True)
