"""``/api/v1/lecture-media`` — serve self-hosted lecture videos.

``GET /{media_id}`` streams the video bytes back with HTTP **Range** support so
``expo-video`` can seek and buffer without ever downloading a multi-hundred-MB
file. Delivery accepts either a bearer token or a short-lived signed token
returned by ``POST /{media_id}/token``. The signed token is a plain JWT
(HS256) whose payload carries the media id and a short expiry; the client drops
it into the ``uri`` and expo-video has no headers to set.

Authorization: a viewer may stream an object it owns, or any lecture that points
at the object and belongs to a **published** course whose lecture is **published**
and (for hosted media) whose ``processing_status`` is ``ready``.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request, status
from fastapi.responses import StreamingResponse

from app.api.deps import CurrentUser, DbSession
from app.core.errors import ApiError, ErrorCode
from app.models import MediaAsset
from app.services.storage import video_storage
from app.services.tokens import (
    create_stream_token,
    decode_access_token,
    get_settings,
)

router = APIRouter(prefix="/lecture-media", tags=["lecture media"])

_media_id = Annotated[
    str, Path(description="The media id of a self-hosted lecture video.")]
_token = Annotated[
    str | None,
    Query(description="Short-lived signed token (POST /{media_id}/token)."),
]


def _verify_stream_token(media_id: str, token: str):
    """Return the caller if ``token`` is valid for ``media_id``; otherwise None."""

    settings = get_settings()
    try:
        claims = decode_access_token(
            token, algorithms=[settings.jwt_algorithm]
        )
    except Exception:  # noqa: BLE001
        return None
    if claims.get("sub") != media_id:
        return None
    return claims.get("actor")


def _course_published_lecture_visible(session, media: MediaAsset) -> bool:
    """True when a published, published-status lecture references this object."""

    from sqlalchemy import select
    from app.models import CourseLecture
    from app.models.enums import LectureStatus

    statement = (
        select(CourseLecture)
        .join(CourseLecture.section)
        .where(CourseLecture.media_id == media.id)
        .where(CourseLecture.status == LectureStatus.PUBLISHED)
        .where(CourseLecture.processing_status == "ready")
    )
    return session.execute(statement).scalars().first() is not None


def _serve(media: MediaAsset, start: int | None, range_header: str | None) -> StreamingResponse:
    """Stream a finished object with byte-range support."""

    from app.core.config import get_settings

    settings = get_settings()
    try:
        size = video_storage.object_size(media.storage_key)
    except FileNotFoundError:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="That video file is no longer available.",
        )

    stream = video_storage.open_stream(media.storage_key, start)
    headers = {
        "Accept-Ranges": "bytes",
        "Content-Type": media.mime_type,
        "X-Content-Type-Options": "nosniff",
    }

    total = size
    if range_header and range_header.startswith("bytes="):
        try:
            _, spec = range_header.split("=", 1)
            start_str, end_str = (
                spec.split("-", 1) if "-" in spec else (spec, None)
            )
            start = int(start_str) if start_str else None
            end = int(end_str) if end_str else None
        except ValueError:
            raise ApiError(
                status_code=416,
                code=ErrorCode.UNPROCESSABLE,
                message="That range could not be parsed.",
            )

    if start is not None:
        if end is None:
            end = total - 1
        if start < 0 or start >= total or end >= total:
            raise ApiError(
                status_code=416,
                code=ErrorCode.UNPROCESSABLE,
                message="That range is out of bounds.",
            )
        stream.stream.seek(start)
        length = end - start + 1
        headers["Content-Length"] = str(length)
        headers["Content-Range"] = f"bytes {start}-{end}/{total}"
        return StreamingResponse(
            stream.stream,
            status_code=206,
            headers=headers,
            media_type=media.mime_type,
        )

    headers["Content-Length"] = str(total)
    return StreamingResponse(
        stream.stream,
        status_code=200,
        headers=headers,
        media_type=media.mime_type,
    )


@router.get(
    "/{media_id}",
    status_code=status.HTTP_200_OK,
    summary="Stream a self-hosted lecture video",
)
async def stream_lecture_media(
    request: Request,
    media_id: _media_id,
    session: DbSession,
    current_user: CurrentUser,
    token: _token | None = None,
) -> StreamingResponse:
    """Stream the video bytes for a lecture's self-hosted video."""

    from app.core.config import get_settings
    from app.models import CourseLecture
    from app.models.enums import LectureStatus

    media = session.get(MediaAsset, media_id)
    if media is None:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="That media could not be found.",
        )

    viewer = _verify_stream_token(media_id, token) if token else None
    if viewer is None:
        viewer = current_user

    if viewer.id != media.owner_id and not _course_published_lecture_visible(
        session, media
    ):
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="That video is not available.",
        )

@router.post(
    "/{media_id}/token",
    status_code=status.HTTP_200_OK,
    summary="Issue a short-lived signed stream token",
)
def stream_token(
    media_id: _media_id,
    session: DbSession,
    current_user: CurrentUser,
) -> dict:
    """Issue a short-lived token scoped to a single media object."""

    from app.core.config import get_settings
    from app.models import CourseLecture
    from app.models.enums import LectureStatus

    media = session.get(MediaAsset, media_id)
    if media is None:
        raise ApiError(
            status_code=404,
            code=ErrorCode.NOT_FOUND,
            message="That media could not be found.",
        )

    # A caller may obtain a token for their own uploads, or for any lecture that
    # is publicly published. Do not leak tokens for private objects.
    if media.owner_id != current_user.id:
        if not _course_published_lecture_visible(session, media):
            raise ApiError(
                status_code=404,
                code=ErrorCode.NOT_FOUND,
                message="That media is not available.",
            )

    settings = get_settings()
    ttl = min(settings.video_stream_url_ttl_seconds, 300)
    token = create_stream_token(media_id, current_user.id, ttl)
    return {"token": token}

    return _serve(media, None, request.headers.get("range"))
