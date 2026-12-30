"""``/profile/awards`` — academic and professional honours.

An award is a claim an issuer can back: title, issuing organisation, date,
category, credential id, verification URL, optional supporting document, and a
server-owned verification status.

Ownership is enforced on every write: only the award's owner may read, patch, or
delete it. Verification status is never client-writable.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response, status

from app.api.deps import CandidateUser, DbSession
from app.core.errors import ApiError, ErrorCode
from app.schemas.award import (
    AwardCreate,
    AwardRead,
    AwardUpdate,
    AwardVerificationRequest,
)
from app.services import award as svc

router = APIRouter(tags=["profile"])


@router.get(
    "/profile/awards",
    response_model=list[AwardRead],
    summary="List my awards, newest first",
)
def list_awards(
    current_user: CandidateUser,
    session: DbSession,
) -> list[AwardRead]:
    return svc.list_awards(session, current_user.id)


@router.post(
    "/profile/awards",
    response_model=AwardRead,
    status_code=status.HTTP_201_CREATED,
    summary="Add one award owned by the caller",
)
def create_award(
    payload: AwardCreate,
    current_user: CandidateUser,
    session: DbSession,
) -> AwardRead:
    return svc.create_award(session, current_user, payload)


@router.patch(
    "/profile/awards/{award_id}",
    response_model=AwardRead,
    summary="Update one award (client-writable fields only)",
)
def update_award(
    award_id: str,
    payload: AwardUpdate,
    current_user: CandidateUser,
    session: DbSession,
) -> AwardRead:
    return svc.update_award(session, current_user, award_id, payload)


@router.delete(
    "/profile/awards/{award_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete one award (owner only)",
)
def delete_award(
    award_id: str,
    current_user: CandidateUser,
    session: DbSession,
) -> Response:
    svc.delete_award(session, current_user, award_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/profile/awards/{award_id}/verify-request",
    response_model=AwardRead,
    summary="Ask for this award to be verified (server-owned status)",
)
def request_verification(
    award_id: str,
    current_user: CandidateUser,
    session: DbSession,
) -> AwardRead:
    """``POST /profile/awards/{id}/verify-request`` — ask for verification.

    V1 records the intent and sets the status to ``pending``. No review process
    exists yet, so the award stays ``unverified`` until Phase 2 adds one. The
    client must never render a verified badge for a ``pending`` award.
    """
    return svc.request_verification(session, current_user, award_id)
