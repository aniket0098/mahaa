"""``/profile/languages`` — languages a user speaks with proficiency levels.

Proficiency follows a CEFR-inspired closed set. One row per (user, language) pair
— a language can be claimed once.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response, status

from app.api.deps import CandidateUser, DbSession
from app.schemas.language import LanguageCreate, LanguageRead, LanguageUpdate
from app.services import language as svc

router = APIRouter(tags=["profile"])


@router.get(
    "/profile/languages",
    response_model=list[LanguageRead],
    summary="List my languages, native first then alphabetical",
)
def list_languages(
    current_user: CandidateUser,
    session: DbSession,
) -> list[LanguageRead]:
    return svc.list_languages(session, current_user.id)


@router.post(
    "/profile/languages",
    response_model=LanguageRead,
    status_code=status.HTTP_201_CREATED,
    summary="Claim one language",
)
def create_language(
    payload: LanguageCreate,
    current_user: CandidateUser,
    session: DbSession,
) -> LanguageRead:
    return svc.create_language(session, current_user, payload)


@router.patch(
    "/profile/languages/{language_id}",
    response_model=LanguageRead,
    summary="Update one language claim (owner only)",
)
def update_language(
    language_id: str,
    payload: LanguageUpdate,
    current_user: CandidateUser,
    session: DbSession,
) -> LanguageRead:
    return svc.update_language(session, current_user, language_id, payload)


@router.delete(
    "/profile/languages/{language_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete one language claim (owner only)",
)
def delete_language(
    language_id: str,
    current_user: CandidateUser,
    session: DbSession,
) -> Response:
    svc.delete_language(session, current_user, language_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
