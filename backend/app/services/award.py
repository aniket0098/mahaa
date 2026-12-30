"""Academic and professional award service.

An award is a claim an issuer can back: title, issuing organisation, date,
category, credential id, verification URL, optional supporting document, and a
server-owned verification status.

Ownership is enforced on every write: only the award's owner may read, patch, or
delete it. Verification status is never client-writable — only the service can
transition it to ``verified``.
"""

from __future__ import annotations

from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ApiError, ErrorCode
from app.models import User, UserAward
from app.schemas.award import AwardCreate, AwardRead, AwardUpdate
from app.services.ownership import get_owned, parse_id


def _iso(value) -> str | None:
    return value.isoformat() if value is not None else None


def award_read(row: UserAward) -> AwardRead:
    """Turn one ORM row into the wire shape."""
    return AwardRead(
        id=str(row.id),
        title=row.title,
        issuing_organization=row.issuing_organization,
        description=row.description,
        award_date=_iso(row.award_date),
        category=row.category,
        credential_id=row.credential_id,
        verification_url=row.verification_url,
        supporting_document_media_id=(
            str(row.supporting_document_media_id)
            if row.supporting_document_media_id is not None
            else None
        ),
        visibility=row.visibility,
        verification_status=row.verification_status,
        verified_at=_iso(row.verified_at),
        verified_by=row.verified_by,
        created_at=_iso(row.created_at) or "",
        updated_at=_iso(row.updated_at) or "",
    )


def list_awards(session: Session, user_id) -> list[AwardRead]:
    """All awards for one user, newest first."""
    rows = list(
        session.scalars(
            select(UserAward)
            .where(UserAward.user_id == user_id)
            .order_by(UserAward.award_date.desc().nulls_last(), UserAward.id.desc())
        )
    )
    return [award_read(row) for row in rows]


def get_award(session: Session, award_id: str, user_id) -> UserAward:
    """One award, proving it belongs to ``user_id``. Else 404."""
    return get_owned(session, UserAward, parse_id(award_id, "award"), user_id, "award")


def _resolve_document_media(session: Session, viewer: User, raw: str | None):
    """Prove a supporting-document id is a media asset the caller owns.

    Returns the UUID, or ``None`` when no document was provided. An id that
    does not resolve to the caller's own asset is a 404, so another account's
    upload can never be attached to this award.
    """
    if raw is None:
        return None
    from uuid import UUID

    from app.models import MediaAsset
    from sqlalchemy import select

    try:
        asset_id = UUID(str(raw))
    except (TypeError, ValueError):
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="That document was not found or is not yours.",
        ) from None

    asset = session.scalar(
        select(MediaAsset).where(
            MediaAsset.id == asset_id, MediaAsset.owner_id == viewer.id
        )
    )
    if asset is None:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="That document was not found or is not yours.",
        )
    return asset_id


def create_award(session: Session, viewer: User, payload: AwardCreate) -> AwardRead:
    """``POST /profile/awards`` — one new award owned by the caller."""
    document_id = _resolve_document_media(
        session, viewer, payload.supporting_document_media_id
    )
    row = UserAward(
        user_id=viewer.id,
        title=payload.title,
        issuing_organization=payload.issuing_organization,
        description=payload.description,
        award_date=payload.award_date,
        category=payload.category,
        credential_id=payload.credential_id,
        verification_url=payload.verification_url,
        supporting_document_media_id=document_id,
        visibility=payload.visibility,
        verification_status="unverified",
    )
    session.add(row)
    session.commit()
    session.refresh(row)
    return award_read(row)


def update_award(
    session: Session, viewer: User, award_id: str, payload: AwardUpdate
) -> AwardRead:
    """``PATCH /profile/awards/{id}`` — client-writable fields only.

    ``verification_status``, ``verified_at`` and ``verified_by`` are
    deliberately absent from ``AwardUpdate`` and cannot be touched here.
    """
    row = get_award(session, award_id, viewer.id)

    changes = payload.model_dump(exclude_unset=True)
    if "supporting_document_media_id" in changes:
        changes["supporting_document_media_id"] = _resolve_document_media(
            session, viewer, changes["supporting_document_media_id"]
        )
    for field, value in changes.items():
        setattr(row, field, value)

    session.add(row)
    session.commit()
    session.refresh(row)
    return award_read(row)


def delete_award(session: Session, viewer: User, award_id: str) -> None:
    """``DELETE /profile/awards/{id}`` — owner only."""
    row = get_award(session, award_id, viewer.id)
    session.delete(row)
    session.commit()


def request_verification(
    session: Session, viewer: User, award_id: str
) -> AwardRead:
    """``POST /profile/awards/{id}/verify-request`` — ask for verification.

    The service records the request; a reviewer (or a later automated process)
    transitions the status. Until then the award shows ``unverified`` and no
    badge may be rendered for it.
    """
    row = get_award(session, award_id, viewer.id)

    # V1: record the intent. No review process exists yet, so the status stays
    # ``unverified`` and the request is noted for Phase 2.
    row.verification_status = "pending"
    session.add(row)
    session.commit()
    session.refresh(row)
    return award_read(row)
