from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, UUIDPrimaryKeyMixin
from app.models.enums import ApplicationStatus, UserRole, pg_enum


class Application(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "applications"

    # §12.1's application domain — candidates apply to opportunities.
    # Applications are candidate-scoped; the FK to user is through the
    # signed-in candidate's profile, never trust frontend-supplied user IDs.

    applicant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    opportunity_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("opportunities.id", ondelete="RESTRICT"), nullable=False
    )

    # Optional cover letter supplied by the candidate.
    cover_letter: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Timeline
    applied_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    withdrawn_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # Server-owned status — never mutable from the client.
    status: Mapped[ApplicationStatus] = mapped_column(
        pg_enum(ApplicationStatus, "application_status"),
        nullable=False,
        server_default=ApplicationStatus.SUBMITTED.value,
    )

    # Optional recruiter notes (owner-only).
    recruiter_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Interview tracking
    interview_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    interview_feedback: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Relationships
    applicant: Mapped["User"] = relationship(lazy="joined")  # noqa: F821
    opportunity: Mapped["Opportunity"] = relationship(
        back_populates="applications", lazy="joined"
    )
    history: Mapped[list["ApplicationHistory"]] = relationship(
        back_populates="application",
        cascade="all, delete-orphan",
        order_by="ApplicationHistory.created_at.desc()",
    )
    interviews: Mapped[list["Interview"]] = relationship(
        back_populates="application",
        cascade="all, delete-orphan",
        order_by="Interview.scheduled_at.desc()",
    )

    __table_args__ = (
        # One candidate may apply once per opportunity.
        UniqueConstraint(
            "applicant_id", "opportunity_id", name="uq_applications_candidate_opportunity"
        ),
        # Index for status-browsing on the candidate dashboard.
        Index("ix_applications_status", "status"),
        Index("ix_applications_applicant", "applicant_id"),
        Index("ix_applications_opportunity", "opportunity_id"),
    )


class ApplicationHistory(UUIDPrimaryKeyMixin, Base):
    """Audit trail of application status changes.

    Every status transition is recorded here so the candidate and employer can
    see how an application moved through the lifecycle. The row is immutable —
    once written it is never updated or deleted.
    """

    __tablename__ = "application_histories"

    application_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), nullable=False
    )

    #: Who made the change — a candidate (withdrawal) or an employer (all other transitions).
    changed_by_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )

    previous_status: Mapped[ApplicationStatus | None] = mapped_column(
        pg_enum(ApplicationStatus, "application_status_history_previous"),
        nullable=True,
    )
    new_status: Mapped[ApplicationStatus] = mapped_column(
        pg_enum(ApplicationStatus, "application_status_history_new"),
        nullable=False,
    )

    #: Optional message from the employer (e.g. rejection reason).
    message: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    application: Mapped["Application"] = relationship(back_populates="history")
    changed_by: Mapped["User"] = relationship(lazy="joined")

    __table_args__ = (
        Index("ix_application_histories_application", "application_id"),
        Index("ix_application_histories_created_at", "created_at"),
    )


class Interview(UUIDPrimaryKeyMixin, Base):
    """One interview for one application.

    Employers schedule interviews against a submitted application. The interview
    carries its own status (scheduled, completed, cancelled) independent of the
    application's overall status, so an interview can be rescheduled or cancelled
    without changing the application state.

    No video-conferencing integration: ``meeting_url`` is optional free text the
    employer supplies. The client must not treat its presence as confirmation a
    real meeting link exists.
    """

    __tablename__ = "interviews"

    application_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), nullable=False
    )

    #: Who scheduled the interview — must be an employer member of the
    #: opportunity's company.
    scheduled_by_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )

    #: Timezone-aware scheduled start time.
    scheduled_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    #: Timezone-aware scheduled end time, optional.
    ends_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    #: Interview type, free text (e.g. "phone", "video", "onsite", "technical").
    interview_type: Mapped[str | None] = mapped_column(String(80), nullable=True)

    #: Location or meeting information, free text.
    location: Mapped[str | None] = mapped_column(Text, nullable=True)

    #: Employer instructions to the candidate (e.g. "bring ID", "ask for Jane").
    employer_instructions: Mapped[str | None] = mapped_column(Text, nullable=True)

    #: Interview status — scheduled / completed / cancelled / rescheduled.
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="scheduled")

    #: Candidate confirmation — the candidate can confirm or decline.
    candidate_confirmed: Mapped[bool] = mapped_column(
        default=False, server_default="false", nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    application: Mapped["Application"] = relationship(back_populates="interviews")
    scheduled_by: Mapped["User"] = relationship(lazy="joined")

    __table_args__ = (
        Index("ix_interviews_application", "application_id"),
        Index("ix_interviews_scheduled_at", "scheduled_at"),
        Index("ix_interviews_status", "status"),
    )