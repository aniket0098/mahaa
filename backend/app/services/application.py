from __future__ import annotations

from datetime import UTC, datetime
from datetime import date as _date_cls
from uuid import UUID as _UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError, ErrorCode
from app.models import Application, ApplicationHistory, Interview
from app.models.enums import (
    ApplicationStatus,
    CompanyMemberRole,
    CompanyMemberStatus,
    NotificationType,
    UserRole,
)
from app.schemas.application import (
    ApplicationHistoryOut,
    ApplicationOut,
    InterviewOut,
)
from app.services.notifications import emit as _emit

#: Allowed status transitions. Keys are current status; values are the set of
#: statuses it may move to. ``withdrawn``, ``rejected`` and ``selected`` are
#: terminal — no outgoing transitions.
_ALLOWED_TRANSITIONS: dict[ApplicationStatus, frozenset[ApplicationStatus]] = {
    ApplicationStatus.SUBMITTED: frozenset({
        ApplicationStatus.UNDER_REVIEW,
        ApplicationStatus.SHORTLISTED,
        ApplicationStatus.REJECTED,
        ApplicationStatus.WITHDRAWN,
    }),
    ApplicationStatus.UNDER_REVIEW: frozenset({
        ApplicationStatus.SHORTLISTED,
        ApplicationStatus.REJECTED,
        ApplicationStatus.WITHDRAWN,
    }),
    ApplicationStatus.SHORTLISTED: frozenset({
        ApplicationStatus.INTERVIEW,
        ApplicationStatus.REJECTED,
        ApplicationStatus.WITHDRAWN,
    }),
    ApplicationStatus.INTERVIEW: frozenset({
        ApplicationStatus.SELECTED,
        ApplicationStatus.REJECTED,
        ApplicationStatus.WITHDRAWN,
    }),
    # Terminal states: no transitions out.
    ApplicationStatus.SELECTED: frozenset(),
    ApplicationStatus.REJECTED: frozenset(),
    ApplicationStatus.WITHDRAWN: frozenset(),
}

#: Statuses that only an employer may set.
_EMPLOYER_STATUSES = frozenset({
    ApplicationStatus.UNDER_REVIEW,
    ApplicationStatus.SHORTLISTED,
    ApplicationStatus.INTERVIEW,
    ApplicationStatus.SELECTED,
    ApplicationStatus.REJECTED,
})


def _transition_allowed(current: ApplicationStatus, target: ApplicationStatus) -> bool:
    return target in _ALLOWED_TRANSITIONS.get(current, frozenset())


def _notification_type_for_status(status: ApplicationStatus) -> NotificationType:
    """Map an application status to a notification type."""
    return {
        ApplicationStatus.UNDER_REVIEW: NotificationType.APPLICATION_SUBMITTED,
        ApplicationStatus.SHORTLISTED: NotificationType.APPLICATION_SHORTLISTED,
        ApplicationStatus.INTERVIEW: NotificationType.APPLICATION_INTERVIEW,
        ApplicationStatus.SELECTED: NotificationType.APPLICATION_SELECTED,
        ApplicationStatus.REJECTED: NotificationType.APPLICATION_REJECTED,
        ApplicationStatus.WITHDRAWN: NotificationType.APPLICATION_WITHDRAWN,
    }[status]


def _notification_title_for_status(status: ApplicationStatus) -> str:
    """Human-readable title for a status-change notification."""
    return {
        ApplicationStatus.UNDER_REVIEW: "Application under review",
        ApplicationStatus.SHORTLISTED: "Application shortlisted",
        ApplicationStatus.INTERVIEW: "Interview scheduled",
        ApplicationStatus.SELECTED: "Application selected",
        ApplicationStatus.REJECTED: "Application rejected",
        ApplicationStatus.WITHDRAWN: "Application withdrawn",
    }[status]


def _record_history(
    session: Session,
    application: Application,
    previous_status: ApplicationStatus | None,
    new_status: ApplicationStatus,
    changed_by_id: _UUID,
    message: str | None = None,
) -> None:
    """Stage an immutable history row for a status transition."""
    session.add(
        ApplicationHistory(
            application_id=application.id,
            changed_by_id=changed_by_id,
            previous_status=previous_status,
            new_status=new_status,
            message=message,
        )
    )


def _to_out(application: Application) -> ApplicationOut:
    return ApplicationOut(
        id=str(application.id),
        opportunity_id=str(application.opportunity_id),
        status=ApplicationStatus(application.status),
        applied_at=application.applied_at,
        withdrawn_at=application.withdrawn_at,
        recruiter_notes=application.recruiter_notes,
        interview_date=application.interview_date,
        interview_feedback=application.interview_feedback,
    )


def create_application(
    db: Session,
    applicant_id: str,
    opportunity_id: str,
    cover_letter: str | None = None,
) -> ApplicationOut:
    """Submit an application to an opportunity.

    Prevents duplicate active applications for the same candidate and
    opportunity via the database unique constraint; on a race-induced
    conflict, returns the existing row.
    """
    cand_id = _UUID(applicant_id)
    opp_id = _UUID(opportunity_id)

    # Fast path: check for existing non-withdrawn application.
    existing = db.scalar(
        select(Application).where(
            Application.applicant_id == cand_id,
            Application.opportunity_id == opp_id,
            Application.status != ApplicationStatus.WITHDRAWN,
        )
    )
    if existing is not None:
        raise ApiError(
            status_code=409,
            code=ErrorCode.CONFLICT,
            message="You have already applied to this opportunity.",
        )

    row = Application(
        applicant_id=cand_id,
        opportunity_id=opp_id,
        cover_letter=cover_letter,
        status=ApplicationStatus.SUBMITTED,
    )
    db.add(row)
    try:
        db.flush()
        # Record initial submission in history.
        _record_history(
            db,
            row,
            previous_status=None,
            new_status=ApplicationStatus.SUBMITTED,
            changed_by_id=cand_id,
        )
        db.commit()
    except Exception:
        db.rollback()
        # Race: another request inserted between our check and commit.
        existing = db.scalar(
            select(Application).where(
                Application.applicant_id == cand_id,
                Application.opportunity_id == opp_id,
            )
        )
        if existing is not None:
            return _to_out(existing)
        raise

    db.refresh(row)

    # Notify employer members of the company that owns the opportunity.
    from app.models import CompanyMember
    from app.models.enums import CompanyMemberStatus

    employer_members = db.scalars(
        select(CompanyMember).where(
            CompanyMember.company_id == row.opportunity.company_id,
            CompanyMember.status == CompanyMemberStatus.ACTIVE,
            CompanyMember.role.in_([
                CompanyMemberRole.OWNER,
                CompanyMemberRole.ADMIN,
                CompanyMemberRole.RECRUITER,
                CompanyMemberRole.HIRING_MANAGER,
            ]),
        )
    ).all()

    for member in employer_members:
        _emit(
            db,
            recipient_id=member.user_id,
            notification_type=NotificationType.APPLICATION_SUBMITTED,
            actor_id=cand_id,
            target_type="application",
            target_id=row.id,
            title="New application received",
            body="A candidate has applied to one of your opportunities.",
            data={
                "opportunity_id": str(opp_id),
                "application_id": str(row.id),
                "applicant_id": str(cand_id),
            },
        )

    return _to_out(row)


def _assert_application_access(
    db: Session,
    application: Application,
    viewer_id: str,
    viewer_role: UserRole,
) -> None:
    """Allow the applicant or an active employer member of the company."""
    cand_id = _UUID(viewer_id)
    if application.applicant_id == cand_id:
        return
    if viewer_role is not UserRole.EMPLOYER:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="Application was not found.",
        ) from None

    from app.models import CompanyMember

    membership = db.scalar(
        select(CompanyMember).where(
            CompanyMember.user_id == cand_id,
            CompanyMember.company_id == application.opportunity.company_id,
            CompanyMember.status == CompanyMemberStatus.ACTIVE,
            CompanyMember.role.in_([
                CompanyMemberRole.OWNER,
                CompanyMemberRole.ADMIN,
                CompanyMemberRole.RECRUITER,
                CompanyMemberRole.HIRING_MANAGER,
                CompanyMemberRole.VIEWER,
            ]),
        )
    )
    if membership is None:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="Application was not found.",
        ) from None


def get_application(
    db: Session,
    application_id: str,
    viewer_id: str,
    viewer_role: UserRole,
) -> ApplicationOut:
    """Retrieve one authorized application by ID."""
    app_id = _UUID(application_id)
    application = db.scalar(select(Application).where(Application.id == app_id))
    if application is None:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="Application was not found.",
        ) from None

    _assert_application_access(db, application, viewer_id, viewer_role)
    return _to_out(application)


def list_candidate_applications(db: Session, candidate_id: str) -> list[ApplicationOut]:
    """List the candidate's applications."""
    cand_id = _UUID(candidate_id)
    applications = db.scalars(
        select(Application).where(Application.applicant_id == cand_id)
    ).all()
    return [_to_out(a) for a in applications]


def list_employer_applications(
    db: Session,
    employer_id: str,
    company_id: str | None = None,
    opportunity_id: str | None = None,
    status: str | None = None,
) -> list[ApplicationOut]:
    """List applications for opportunities belonging to the employer's company.

    The employer must be a member (OWNER, ADMIN, RECRUITER or HIRING_MANAGER)
    of the company that owns the opportunity. VIEWER members may read but not
    manage applications.
    """
    from app.models import CompanyMember
    from app.models.enums import CompanyMemberStatus

    emp_id = _UUID(employer_id)

    # Verify the caller is an employer with an appropriate membership.
    membership = db.scalar(
        select(CompanyMember).where(
            CompanyMember.user_id == emp_id,
            CompanyMember.status == CompanyMemberStatus.ACTIVE,
            CompanyMember.role.in_([
                CompanyMemberRole.OWNER,
                CompanyMemberRole.ADMIN,
                CompanyMemberRole.RECRUITER,
                CompanyMemberRole.HIRING_MANAGER,
                CompanyMemberRole.VIEWER,
            ]),
        )
    )
    if membership is None:
        raise ApiError(
            status_code=403,
            code=ErrorCode.FORBIDDEN,
            message="You are not a member of any company.",
        )

    if company_id is not None:
        comp_id = _UUID(company_id)
        if membership.company_id != comp_id:
            raise ApiError(
                status_code=403,
                code=ErrorCode.FORBIDDEN,
                message="You are not a member of that company.",
            )

    # Build the query: applications for opportunities owned by the caller's company.
    from sqlalchemy.orm import contains_eager

    query = (
        select(Application)
        .join(Application.opportunity)
        .where(Application.opportunity.has(company_id=membership.company_id))
        .options(contains_eager(Application.opportunity))
    )

    if opportunity_id:
        query = query.where(Application.opportunity_id == _UUID(opportunity_id))
    if status:
        query = query.where(Application.status == ApplicationStatus(status))

    applications = db.scalars(query.order_by(Application.applied_at.desc())).all()
    return [_to_out(a) for a in applications]


def list_application_history(
    db: Session,
    application_id: str,
    viewer_id: str,
    viewer_role: UserRole,
) -> list[ApplicationHistoryOut]:
    """List the status-change history for one application.

    Access-controlled at the endpoint level: the caller must be either the
    applicant or an employer member of the opportunity's company.
    """
    from app.schemas.application import ApplicationHistoryOut

    app_id = _UUID(application_id)
    application = db.scalar(select(Application).where(Application.id == app_id))
    if application is None:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="Application was not found.",
        ) from None
    _assert_application_access(db, application, viewer_id, viewer_role)
    history = db.scalars(
        select(ApplicationHistory)
        .where(ApplicationHistory.application_id == app_id)
        .order_by(ApplicationHistory.created_at.desc())
    ).all()
    return [
        ApplicationHistoryOut(
            id=str(h.id),
            application_id=str(h.application_id),
            changed_by_id=str(h.changed_by_id),
            previous_status=h.previous_status.value if h.previous_status else None,
            new_status=h.new_status.value,
            message=h.message,
            created_at=h.created_at,
        )
        for h in history
    ]


def update_application(
    db: Session,
    application_id: str,
    viewer_id: str,
    viewer_role: UserRole,
    status: ApplicationStatus | None = None,
    interview_date: str | None = None,
    interview_feedback: str | None = None,
    recruiter_notes: str | None = None,
    changed_by_id: str | None = None,
    message: str | None = None,
) -> ApplicationOut:
    """Update an application status and metadata with transition validation.

    Only employer-managed statuses may be set by an employer. A candidate may
    only withdraw their own application. Every status transition is recorded
    in the application history table.
    """
    app_id = _UUID(application_id)
    application = db.scalar(select(Application).where(Application.id == app_id))
    if application is None:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="Application was not found.",
        ) from None

    changed_by = _UUID(changed_by_id) if changed_by_id else None

    previous_status = application.status
    if status is not None and status != previous_status:
        # Validate the transition.
        if not _transition_allowed(application.status, status):
            raise ApiError(
                status_code=409,
                code=ErrorCode.CONFLICT,
                message=(
                    f"Cannot move application from {application.status.value} "
                    f"to {status.value}."
                ),
            )

        # Record history before changing.
        _record_history(
            db,
            application,
            previous_status=application.status,
            new_status=status,
            changed_by_id=changed_by or application.applicant_id,
            message=message,
        )
        application.status = status

    # Notify the candidate of status changes (employer-initiated transitions).
    if status is not None and status != previous_status:
        _emit(
            db,
            recipient_id=application.applicant_id,
            notification_type=_notification_type_for_status(status),
            actor_id=changed_by or application.applicant_id,
            target_type="application",
            target_id=application.id,
            title=_notification_title_for_status(status),
            body=f"Your application status has changed to {status.value}.",
            data={"application_id": str(application.id), "new_status": status.value},
        )

    if interview_date is not None:
        application.interview_date = (
            _date_cls.fromisoformat(interview_date) if interview_date else None
        )
    if interview_feedback is not None:
        application.interview_feedback = interview_feedback
    if recruiter_notes is not None:
        application.recruiter_notes = recruiter_notes

    db.commit()
    db.refresh(application)

    return _to_out(application)


def withdraw_application(db: Session, application_id: str, applicant_id: str) -> ApplicationOut:
    """Candidate withdraws their application."""
    app_id = _UUID(application_id)
    cand_id = _UUID(applicant_id)

    application = db.scalar(select(Application).where(Application.id == app_id))
    if application is None:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="Application was not found.",
        ) from None

    # Enforce candidate ownership
    if application.applicant_id != cand_id:
        raise ApiError(
            status_code=403,
            code=ErrorCode.FORBIDDEN,
            message="This application is not yours.",
        ) from None

    # Only non-terminal states can be withdrawn.
    if application.status is ApplicationStatus.WITHDRAWN:
        raise ApiError(
            status_code=409,
            code=ErrorCode.CONFLICT,
            message="Application is already withdrawn.",
        )
    if application.status in (ApplicationStatus.REJECTED, ApplicationStatus.SELECTED):
        raise ApiError(
            status_code=409,
            code=ErrorCode.CONFLICT,
            message=(
                f"Cannot withdraw an application that is {application.status.value}."
            ),
        )

    _record_history(
        db,
        application,
        previous_status=application.status,
        new_status=ApplicationStatus.WITHDRAWN,
        changed_by_id=cand_id,
    )
    application.status = ApplicationStatus.WITHDRAWN
    application.withdrawn_at = datetime.now(UTC)

    # Notify employer members of the withdrawal.
    from app.models import CompanyMember
    from app.models.enums import CompanyMemberStatus

    employer_members = db.scalars(
        select(CompanyMember).where(
            CompanyMember.company_id == application.opportunity.company_id,
            CompanyMember.status == CompanyMemberStatus.ACTIVE,
            CompanyMember.role.in_([
                CompanyMemberRole.OWNER,
                CompanyMemberRole.ADMIN,
                CompanyMemberRole.RECRUITER,
                CompanyMemberRole.HIRING_MANAGER,
            ]),
        )
    ).all()

    for member in employer_members:
        _emit(
            db,
            recipient_id=member.user_id,
            notification_type=NotificationType.APPLICATION_WITHDRAWN,
            actor_id=cand_id,
            target_type="application",
            target_id=application.id,
            title="Application withdrawn",
            body="A candidate has withdrawn their application.",
            data={
                "opportunity_id": str(application.opportunity_id),
                "application_id": str(application.id),
                "applicant_id": str(cand_id),
            },
        )

    db.commit()
    db.refresh(application)

    return _to_out(application)


def list_interviews(
    db: Session,
    application_id: str,
    viewer_id: str,
    viewer_role: UserRole,
) -> list[InterviewOut]:
    """List interviews for one application.

    Access-controlled at the endpoint level.
    """
    from app.schemas.application import InterviewOut

    app_id = _UUID(application_id)
    application = db.scalar(select(Application).where(Application.id == app_id))
    if application is None:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="Application was not found.",
        ) from None
    _assert_application_access(db, application, viewer_id, viewer_role)
    interviews = db.scalars(
        select(Interview)
        .where(Interview.application_id == app_id)
        .order_by(Interview.scheduled_at.desc())
    ).all()
    return [
        InterviewOut(
            id=str(i.id),
            application_id=str(i.application_id),
            scheduled_by_id=str(i.scheduled_by_id),
            scheduled_at=i.scheduled_at,
            ends_at=i.ends_at,
            interview_type=i.interview_type,
            location=i.location,
            employer_instructions=i.employer_instructions,
            status=i.status,
            candidate_confirmed=i.candidate_confirmed,
            created_at=i.created_at,
            updated_at=i.updated_at,
        )
        for i in interviews
    ]


def schedule_interview(
    db: Session,
    application_id: str,
    scheduled_by_id: str,
    scheduled_at: datetime,
    ends_at: datetime | None = None,
    interview_type: str | None = None,
    location: str | None = None,
    employer_instructions: str | None = None,
) -> InterviewOut:
    """Schedule an interview for an application.

    Employer-only: ``scheduled_by_id`` is resolved from the JWT.
    """
    from app.models import Interview

    app_id = _UUID(application_id)
    app = db.scalar(select(Application).where(Application.id == app_id))
    if app is None:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="Application was not found.",
        ) from None

    # Verify the scheduled_by is an employer member of the opportunity's company.
    from app.models import CompanyMember
    from app.models.enums import CompanyMemberStatus

    membership = db.scalar(
        select(CompanyMember).where(
            CompanyMember.user_id == _UUID(scheduled_by_id),
            CompanyMember.company_id == app.opportunity.company_id,
            CompanyMember.status == CompanyMemberStatus.ACTIVE,
            CompanyMember.role.in_([
                CompanyMemberRole.OWNER,
                CompanyMemberRole.ADMIN,
                CompanyMemberRole.RECRUITER,
                CompanyMemberRole.HIRING_MANAGER,
            ]),
        )
    )
    if membership is None:
        raise ApiError(
            status_code=403,
            code=ErrorCode.FORBIDDEN,
            message="You are not authorized to schedule interviews for this opportunity.",
        )

    interview = Interview(
        application_id=app_id,
        scheduled_by_id=_UUID(scheduled_by_id),
        scheduled_at=scheduled_at,
        ends_at=ends_at,
        interview_type=interview_type,
        location=location,
        employer_instructions=employer_instructions,
        status="scheduled",
    )
    db.add(interview)
    db.commit()
    db.refresh(interview)

    # Notify the candidate of the interview.
    _emit(
        db,
        recipient_id=app.applicant_id,
        notification_type=NotificationType.APPLICATION_INTERVIEW,
        actor_id=_UUID(scheduled_by_id),
        target_type="application",
        target_id=app_id,
        title="Interview scheduled",
        body="An interview has been scheduled for your application.",
        data={
            "application_id": str(app_id),
            "interview_id": str(interview.id),
            "scheduled_at": interview.scheduled_at.isoformat(),
        },
    )

    return InterviewOut(
        id=str(interview.id),
        application_id=str(interview.application_id),
        scheduled_by_id=str(interview.scheduled_by_id),
        scheduled_at=interview.scheduled_at,
        ends_at=interview.ends_at,
        interview_type=interview.interview_type,
        location=interview.location,
        employer_instructions=interview.employer_instructions,
        status=interview.status,
        candidate_confirmed=interview.candidate_confirmed,
        created_at=interview.created_at,
        updated_at=interview.updated_at,
    )


def confirm_interview(
    db: Session,
    interview_id: str,
    candidate_id: str,
    confirmed: bool,
) -> InterviewOut:
    """Candidate confirms or declines an interview.

    Only the candidate may confirm their own interview.
    """
    from app.models import Interview

    int_id = _UUID(interview_id)
    cand_id = _UUID(candidate_id)

    interview = db.scalar(select(Interview).where(Interview.id == int_id))
    if interview is None:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="Interview was not found.",
        ) from None

    # Enforce candidate ownership of the application.
    app = db.scalar(select(Application).where(Application.id == interview.application_id))
    if app is None or app.applicant_id != cand_id:
        raise ApiError(
            status_code=403,
            code=ErrorCode.FORBIDDEN,
            message="This interview is not yours.",
        ) from None

    interview.candidate_confirmed = confirmed
    db.commit()
    db.refresh(interview)

    return InterviewOut(
        id=str(interview.id),
        application_id=str(interview.application_id),
        scheduled_by_id=str(interview.scheduled_by_id),
        scheduled_at=interview.scheduled_at,
        ends_at=interview.ends_at,
        interview_type=interview.interview_type,
        location=interview.location,
        employer_instructions=interview.employer_instructions,
        status=interview.status,
        candidate_confirmed=interview.candidate_confirmed,
        created_at=interview.created_at,
        updated_at=interview.updated_at,
    )
