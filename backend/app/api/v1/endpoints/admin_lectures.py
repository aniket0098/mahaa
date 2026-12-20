"""Staff lecture management — external catalogue and admin actions.

All endpoints are gated to staff roles (admin / college).
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Path, Query, status
from fastapi.responses import JSONResponse

from app.api.deps import CurrentUser, DbSession
from app.models.enums import UserRole
from app.schemas.lectures import LectureOut, LectureListParams
from app.services import lectures as lecture_svc
from app.services import providers
from app.services.lectures import create_external_lecture

router = APIRouter(prefix="/admin/lectures", tags=["lecture management"])
STAFF_ROLES = (UserRole.ADMIN, UserRole.COLLEGE)


def _require_staff(principal: CurrentUser):
    if principal.role not in STAFF_ROLES:
        return JSONResponse(
            status_code=403,
            content={
                "error": {
                    "code": "forbidden",
                    "message": "This area is for admin and college accounts.",
                }
            },
        )
    return principal


@router.get(
    "/external",
    response_model=list[LectureOut],
    summary="List externally added lectures",
)
def list_external_lectures(
    session: DbSession,
    principal: CurrentUser,
    params: LectureListParams = Query(),
) -> list[LectureOut]:
    """Return published external lectures the caller may see."""

    principal = _require_staff(principal)
    if isinstance(principal, JSONResponse):
        return principal
    params.status = "published"
    return lecture_svc.list_published_lectures(session, params)


@router.post(
    "/external",
    response_model=LectureOut,
    status_code=status.HTTP_201_CREATED,
    summary="Add an externally hosted lecture by URL",
)
def create_external_lecture_endpoint(
    payload: dict,
    session: DbSession,
    principal: CurrentUser,
) -> LectureOut:
    """Persist a third-party lecture after validating provider embedding."""

    principal = _require_staff(principal)
    if isinstance(principal, JSONResponse):
        return principal

    title = str(payload.get("title", "") or "").strip()
    external_url = str(payload.get("external_url", "") or "").strip()
    if not title or not providers.is_allowed_url(external_url):
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "validation_error",
                    "message": "Enter a valid https:// lecture URL.",
                }
            },
        )

    external_video_id, provider = providers.extract(
        external_url, session, top_level_only=True
    )
    if not external_video_id:
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "unprocessable",
                    "message": (
                        "Could not identify a video on this page. "
                        "Only support-provider pages are admitted."
                    ),
                }
            },
        )

    embed_kind = providers.embed_kind(external_video_id)
    if embed_kind is None:
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "unprocessable",
                    "message": (
                        "This provider does not allow embedding. "
                        "Choose another lecture or open its page."
                    ),
                }
            },
        )

    record = create_external_lecture(
        session,
        lecturer_id=principal.id,
        title=title,
        external_url=external_url,
        external_video_id=external_video_id,
        provider=provider,
        language=payload.get("language"),
        difficulty=payload.get("difficulty"),
        tags=payload.get("tags"),
    )
    return lecture_svc.get_lecture(session, str(record.id))
