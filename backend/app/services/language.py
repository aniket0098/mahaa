"""Language service — one language claim per user, one row per (user, language).

Proficiency follows the CEFR-inspired closed set exported from
``app.schemas.language``. The pair (user_id, language) is unique at the
database level, so a language can never be claimed twice.
"""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ApiError, ErrorCode
from app.models import User, UserLanguage
from app.schemas.language import LanguageCreate, LanguageRead, LanguageUpdate
from app.services.ownership import get_owned, parse_id


def _iso(value) -> str | None:
    return value.isoformat() if value is not None else None


def language_read(row: UserLanguage) -> LanguageRead:
    return LanguageRead(
        id=str(row.id),
        language=row.language,
        proficiency=row.proficiency,
        is_native=row.is_native,
        created_at=_iso(row.created_at) or "",
        updated_at=_iso(row.updated_at) or "",
    )


def list_languages(session: Session, user_id) -> list[LanguageRead]:
    """All language claims for one user, native first then alphabetical."""
    rows = list(
        session.scalars(
            select(UserLanguage)
            .where(UserLanguage.user_id == user_id)
            .order_by(UserLanguage.is_native.desc(), UserLanguage.language.asc())
        )
    )
    return [language_read(row) for row in rows]


def get_language(session: Session, language_id: str, user_id) -> UserLanguage:
    """One language claim, proving it belongs to ``user_id``. Else 404."""
    return get_owned(
        session, UserLanguage, parse_id(language_id, "language"), user_id, "language"
    )


def create_language(
    session: Session, viewer: User, payload: LanguageCreate
) -> LanguageRead:
    """``POST /profile/languages`` — claim one language.

    A duplicate (user, language) is a 409, not a silent success: the database
    has a UNIQUE constraint on the pair, and the service checks first so the
    error names the field rather than surfacing a 500 from the index.
    """
    existing = session.scalar(
        select(UserLanguage).where(
            UserLanguage.user_id == viewer.id,
            UserLanguage.language == payload.language,
        )
    )
    if existing is not None:
        raise ApiError(
            status_code=409,
            code=ErrorCode.CONFLICT,
            message="You have already added that language.",
        )

    row = UserLanguage(
        user_id=viewer.id,
        language=payload.language,
        proficiency=payload.proficiency,
        is_native=payload.is_native,
    )
    session.add(row)
    try:
        session.commit()
    except Exception:
        session.rollback()
        raise ApiError(
            status_code=409,
            code=ErrorCode.CONFLICT,
            message="You have already added that language.",
        ) from None
    session.refresh(row)
    return language_read(row)


def update_language(
    session: Session, viewer: User, language_id: str, payload: LanguageUpdate
) -> LanguageRead:
    """``PATCH /profile/languages/{id}`` — owner only."""
    row = get_language(session, language_id, viewer.id)

    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(row, field, value)

    session.add(row)
    try:
        session.commit()
    except Exception:
        session.rollback()
        raise ApiError(
            status_code=409,
            code=ErrorCode.CONFLICT,
            message="You have already added that language.",
        ) from None
    session.refresh(row)
    return language_read(row)


def delete_language(session: Session, viewer: User, language_id: str) -> None:
    """``DELETE /profile/languages/{id}`` — owner only."""
    row = get_language(session, language_id, viewer.id)
    session.delete(row)
    session.commit()
