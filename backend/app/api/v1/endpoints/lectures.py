"""``/lectures`` — the unified lecture catalogue (external + self-hosted).

One list, two source types: a MAHAJOB self-hosted video (``source_type =
self_hosted``), a YouTube embed (``youtube``), or an external embed
(``external_embed``). Published lectures only; drafts and ``processing_status
!= ready`` self-hosted videos never surface.

Teaching note: lectures in this system live inside published courses in Modules.
The catalogue is therefore a projection over ``courses`` joined to their
sections' lectures, so a lecture always shows its course, category, instructor
and source. Only the course owner/instructor can create or manage rows; a
candidate only ever reads the public catalogue.
"""

from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Path, Query, status
from fastapi.responses import JSONResponse

from app.api.deps import CurrentUser, DbSession
from app.models.enums import LectureStatus
from app.schemas.lectures import LectureListParams, LectureOut
from app.services import lectures as svc

router = APIRouter(prefix="/lectures", tags=["lectures"])

Id = Annotated[
    str,
    Path(description="A lecture id. A malformed id answers 404, not 422."),
]


@router.get(
    "",
    response_model=list[LectureOut],
    summary="List published lectures — external and MAHAJOB-hosted",
)
def list_lectures(
    session: DbSession,
    principal: CurrentUser,
    params: LectureListParams = Query(),
) -> list[LectureOut]:
    """Return the catalogue rows the caller may see."""

    return svc.list_published_lectures(session, params)


@router.get(
    "/{lecture_id}",
    response_model=LectureOut,
    summary="Read one lecture",
)
def get_lecture(
    lecture_id: Id,
    session: DbSession,
    principal: CurrentUser,
) -> LectureOut:
    """Return the lecture if it is visible to this viewer."""

    result = svc.get_lecture(session, lecture_id)
    if result is None:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Lecture not found."}},
        )
    return result
