from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import ApplicationStatus


class ApplicationCreate(BaseModel):
    """``POST /applications`` — a candidate submits an application.

    The client sends opportunity_id and optionally a cover letter.
    The applicant_id is resolved from the authenticated session on the
    server — never trust frontend-supplied user IDs.
    """

    model_config = ConfigDict(coerce=True)

    opportunity_id: str = Field(
        description="Id of the opportunity being applied to",
    )
    cover_letter: str | None = Field(
        default=None,
        description="Optional cover letter for the application",
    )


class ApplicationOut(BaseModel):
    """``GET /applications/{id}`` — a single application record.

    Returned to the applicant (own applications only) or to an employer
    viewing an application they own/manage.
    """

    model_config = ConfigDict(frozen=True)

    id: str
    opportunity_id: str
    status: ApplicationStatus
    applied_at: datetime
    withdrawn_at: datetime | None = None
    recruiter_notes: str | None = None
    interview_date: date | None = None
    interview_feedback: str | None = None


class ApplicationUpdate(BaseModel):
    """``PATCH /applications/{id}`` — recruiter updates an application.

    Only fields present are updated; this is partial update friendly.
    """

    model_config = ConfigDict(coerce=True)

    status: ApplicationStatus | None = Field(
        default=None,
        description="Move application to a new status",
    )
    interview_date: date | None = Field(
        default=None,
        description="Record interview date",
    )
    interview_feedback: str | None = Field(
        default=None,
        description="Record interview feedback",
    )
    recruiter_notes: str | None = Field(
        default=None,
        description="Recruiter's internal notes",
    )


class ApplicationHistoryOut(BaseModel):
    """``GET /applications/{id}/history`` — one status-change event.

    Immutable audit trail: previous status, new status, who changed it,
    when, and any employer message.
    """

    model_config = ConfigDict(frozen=True)

    id: str
    application_id: str
    changed_by_id: str
    previous_status: str | None
    new_status: str
    message: str | None
    created_at: datetime


class InterviewOut(BaseModel):
    """``GET /applications/{id}/interviews`` — one interview record.

    Timezone-aware timestamps; no video-conferencing integration implied.
    """

    model_config = ConfigDict(frozen=True)

    id: str
    application_id: str
    scheduled_by_id: str
    scheduled_at: datetime
    ends_at: datetime | None
    interview_type: str | None
    location: str | None
    employer_instructions: str | None
    status: str
    candidate_confirmed: bool
    created_at: datetime
    updated_at: datetime


class InterviewCreate(BaseModel):
    """``POST /applications/{id}/interviews`` — schedule an interview.

    Employer-only: ``scheduled_by_id`` is resolved from the JWT, never trusted
    from the frontend.
    """

    model_config = ConfigDict(coerce=True)

    scheduled_at: datetime
    ends_at: datetime | None = None
    interview_type: str | None = None
    location: str | None = None
    employer_instructions: str | None = None