from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Path, Query, status

from app.api.deps import DbSession, CurrentUser, EmployerUser
from app.schemas.application import (
    ApplicationCreate,
    ApplicationHistoryOut,
    ApplicationOut,
    ApplicationUpdate,
    InterviewCreate,
    InterviewOut,
)
from app.services.application import (
    confirm_interview,
    create_application,
    get_application,
    list_application_history,
    list_candidate_applications,
    list_employer_applications,
    list_interviews,
    schedule_interview,
    update_application,
    withdraw_application,
)

router = APIRouter(prefix="/applications", tags=["applications"])


def _parse_id(raw: str, kind: str) -> uuid.UUID:
    """Parse a string id, answering 404 for malformed values per project convention."""
    try:
        return uuid.UUID(raw)
    except (ValueError, TypeError):
        from fastapi import HTTPException
        raise HTTPException(
            status_code=404,
            detail=f"Invalid {kind} id",
        )


@router.post(
    "",
    response_model=ApplicationOut,
    status_code=status.HTTP_201_CREATED,
    summary="Submit an application to an opportunity",
)
def create_application_endpoint(
    db: DbSession,
    current_user: CurrentUser,
    data: ApplicationCreate,
) -> ApplicationOut:
    """``POST /applications`` — a candidate submits an application.

    The ``applicant_id`` is resolved from the authenticated session —
    never trust frontend-supplied user IDs.
    """
    result = create_application(
        db=db,
        applicant_id=_parse_id(current_user.id, "user"),
        opportunity_id=_parse_id(data.opportunity_id, "opportunity"),
        cover_letter=data.cover_letter,
    )
    return result


@router.get(
    "",
    response_model=list[ApplicationOut],
    summary="List the candidate's applications",
)
def list_candidate_applications_endpoint(
    db: DbSession,
    current_user: CurrentUser,
) -> list[ApplicationOut]:
    """``GET /applications`` — list the candidate's applications."""
    return list_candidate_applications(
        db=db,
        candidate_id=_parse_id(current_user.id, "user"),
    )


@router.get(
    "/employer",
    response_model=list[ApplicationOut],
    summary="List applications for the employer's company opportunities",
)
def list_employer_applications_endpoint(
    db: DbSession,
    current_user: EmployerUser,
    company_id: Annotated[
        str | None,
        Query(description="Filter by company id (must be caller's company)."),
    ] = None,
    opportunity_id: Annotated[
        str | None,
        Query(description="Filter by opportunity id."),
    ] = None,
    status: Annotated[
        str | None,
        Query(description="Filter by application status."),
    ] = None,
) -> list[ApplicationOut]:
    """``GET /applications/employer`` — list applications for employer's opportunities.

    Only employers who are active members of a company may call this.
    """
    return list_employer_applications(
        db=db,
        employer_id=_parse_id(current_user.id, "user"),
        company_id=company_id,
        opportunity_id=opportunity_id,
        status=status,
    )


@router.get(
    "/{application_id}",
    response_model=ApplicationOut,
    summary="Retrieve a single application",
)
def read_application_endpoint(
    application_id: Annotated[str, Path(description="Application id")],
    db: DbSession,
    current_user: CurrentUser,
) -> ApplicationOut:
    """``GET /applications/{id}`` — retrieve a single application."""
    return get_application(
        db=db,
        application_id=application_id,
        viewer_id=_parse_id(current_user.id, "user"),
        viewer_role=current_user.role,
    )


@router.patch(
    "/{application_id}",
    response_model=ApplicationOut,
    summary="Update application status (recruiter only)",
)
def update_application_endpoint(
    db: DbSession,
    application_id: Annotated[str, Path(description="Application id")],
    data: ApplicationUpdate,
    current_user: CurrentUser,
) -> ApplicationOut:
    """``PATCH /applications/{id}`` — update application status and metadata.

    Only the candidate (for withdrawal) or an employer member of the
    opportunity's company may change status.
    """
    return update_application(
        db=db,
        application_id=application_id,
        viewer_id=_parse_id(current_user.id, "user"),
        viewer_role=current_user.role,
        status=data.status,
        interview_date=data.interview_date,
        interview_feedback=data.interview_feedback,
        recruiter_notes=data.recruiter_notes,
        changed_by_id=_parse_id(current_user.id, "user"),
        message=data.recruiter_notes,
    )


@router.patch(
    "/{application_id}/withdraw",
    response_model=ApplicationOut,
    summary="Candidate withdraws their application",
)
def withdraw_application_endpoint(
    db: DbSession,
    current_user: CurrentUser,
    application_id: Annotated[str, Path(description="Application id")],
) -> ApplicationOut:
    """``PATCH /applications/{id}/withdraw`` — candidate withdraws their application."""
    result = withdraw_application(
        db=db,
        application_id=application_id,
        applicant_id=_parse_id(current_user.id, "user"),
    )
    return result


@router.get(
    "/{application_id}/history",
    response_model=list[ApplicationHistoryOut],
    summary="List status-change history for an application",
)
def list_application_history_endpoint(
    db: DbSession,
    application_id: Annotated[str, Path(description="Application id")],
    current_user: CurrentUser,
) -> list[ApplicationHistoryOut]:
    """``GET /applications/{id}/history`` — audit trail of status changes.

    Accessible to the applicant or to an employer member of the
    opportunity's company.
    """
    return list_application_history(
        db=db,
        application_id=application_id,
        viewer_id=_parse_id(current_user.id, "user"),
        viewer_role=current_user.role,
    )


@router.get(
    "/{application_id}/interviews",
    response_model=list[InterviewOut],
    summary="List interviews for an application",
)
def list_interviews_endpoint(
    db: DbSession,
    application_id: Annotated[str, Path(description="Application id")],
    current_user: CurrentUser,
) -> list[InterviewOut]:
    """``GET /applications/{id}/interviews`` — list interview records."""
    return list_interviews(
        db=db,
        application_id=application_id,
        viewer_id=_parse_id(current_user.id, "user"),
        viewer_role=current_user.role,
    )


@router.post(
    "/{application_id}/interviews",
    response_model=InterviewOut,
    status_code=status.HTTP_201_CREATED,
    summary="Schedule an interview for an application",
)
def schedule_interview_endpoint(
    db: DbSession,
    application_id: Annotated[str, Path(description="Application id")],
    data: InterviewCreate,
    current_user: CurrentUser,
) -> InterviewOut:
    """``POST /applications/{id}/interviews`` — schedule an interview."""
    return schedule_interview(
        db=db,
        application_id=application_id,
        scheduled_by_id=_parse_id(current_user.id, "user"),
        scheduled_at=data.scheduled_at,
        ends_at=data.ends_at,
        interview_type=data.interview_type,
        location=data.location,
        employer_instructions=data.employer_instructions,
    )


@router.patch(
    "/interviews/{interview_id}/confirm",
    response_model=InterviewOut,
    summary="Candidate confirms or declines an interview",
)
def confirm_interview_endpoint(
    db: DbSession,
    interview_id: Annotated[str, Path(description="Interview id")],
    confirmed: Annotated[
        bool, Query(description="Whether the candidate confirms the interview.")
    ],
    current_user: CurrentUser,
) -> InterviewOut:
    """``PATCH /interviews/{id}/confirm`` — candidate confirms/declines."""
    return confirm_interview(
        db=db,
        interview_id=interview_id,
        candidate_id=_parse_id(current_user.id, "user"),
        confirmed=confirmed,
    )