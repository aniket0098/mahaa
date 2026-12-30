"""``/profile/cover`` — the account's cover/banner image.

A cover image is purely decorative: it carries no identity meaning, so there is
no verification, no issuer, and no category. It follows the same
authenticated-media access rules as any other ``media_assets`` row — the caller
must own the asset before the account can point at it.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response, status

from app.api.deps import CandidateUser, DbSession
from app.core.errors import ApiError, ErrorCode
from app.models import User
from app.schemas.cover_image import CoverImageRead, CoverImageRemove, CoverImageUpdate
from app.services import cover_image as svc

router = APIRouter(tags=["profile"])


@router.get(
    "/profile/cover",
    response_model=CoverImageRead,
    summary="The account's cover image, if any",
)
def read_cover(
    current_user: CandidateUser,
    session: DbSession,
) -> CoverImageRead:
    """The stored cover, or an empty read model when none is set.

    An empty model means the client renders its default band — never a
    placeholder that pretends a file exists.
    """
    return svc.read_cover(session, current_user.id) or CoverImageRead()


@router.put(
    "/profile/cover",
    response_model=CoverImageRead,
    summary="Point the account at a cover asset it already owns",
)
def set_cover(
    payload: CoverImageUpdate,
    current_user: CandidateUser,
    session: DbSession,
) -> CoverImageRead:
    """``PUT /profile/cover`` — set or replace the cover pointer.

    ``media_id`` must be a ``media_assets`` row the caller uploaded. The service
    proves ownership before storing the pointer. ``media_id: null`` clears the
    pointer, so upload and clear are both served by this route.
    """
    return svc.set_cover(session, current_user, payload)


@router.delete(
    "/profile/cover",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Clear the cover pointer (keep the asset)",
)
def remove_cover(
    current_user: CandidateUser,
    session: DbSession,
) -> Response:
    """``DELETE /profile/cover`` — clear the pointer, keep the bytes.

    The account simply stops pointing at them.
    """
    svc.remove_cover(session, current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
