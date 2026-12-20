"""``/lectures`` engagement API — likes, comments, saves, progress.

All endpoints are gated to the authenticated user (candidate or staff).
Candidates see only published + ready lectures; staff see everything.
"""

from __future__ import annotations

from fastapi import APIRouter, Path, Query, Body, Depends
from fastapi.responses import JSONResponse
from starlette import status

from app.api.deps import CurrentUser, DbSession
from app.schemas.lecture_engagement import (
    LectureLikeOut,
    LectureCommentOut,
    LectureCommentThreadOut,
    ProgressUpdate,
    ProgressRead,
    LectureSaveOut,
    LectureEngagementFilters,
)
from app.services.lecture_engagement import (
    toggle_lecture_like,
    list_lecture_comments,
    create_lecture_comment,
    update_lecture_comment,
    delete_lecture_comment,
    record_lecture_view,
    get_my_progress,
    toggle_lecture_save,
)

router = APIRouter(prefix="/lectures", tags=["lecture engagement"])


# ---------------------------------------------------------------------------
# Like / Unlike
# ---------------------------------------------------------------------------

@router.post(
    "/{lecture_id}/like",
    response_model=LectureLikeOut,
    summary="Like or unlike a lecture",
)
def like_lecture(
    session: DbSession,
    principal: CurrentUser,
    lecture_id: str = Path(..., description="Lecture ID"),
):
    """Toggle like on a lecture.  Idempotent — second call removes the like."""
    try:
        result = toggle_lecture_like(session, lecture_id, principal)
        return result
    except Exception as e:
        if isinstance(e, JSONResponse):
            return e
# ---------------------------------------------------------------------------
# Comments
# ---------------------------------------------------------------------------

@router.get(
    "/{lecture_id}/comments",
    response_model=LectureCommentThreadOut,
    summary="List lecture comments (threaded)",
)
def get_lecture_comments(
    session: DbSession,
    principal: CurrentUser,
    lecture_id: str = Path(..., description="Lecture ID"),
    filters: LectureEngagementFilters = Query(),
):
    """Return top-level comments and reply count for a lecture."""
    try:
        result = list_lecture_comments(session, lecture_id, filters, principal)
        return result
    except Exception as e:
        if isinstance(e, JSONResponse):
            return e
        raise


@router.post(
    "/{lecture_id}/comments",
    response_model=LectureCommentOut,
    summary="Create a comment or reply on a lecture",
)
def create_comment(
    session: DbSession,
    principal: CurrentUser,
    lecture_id: str = Path(..., description="Lecture ID"),
    *,
    body: str = Body(..., min_length=1, max_length=2000),
    parent_id: str | None = Body(default=None, description="Comment ID to reply to"),
):
    """Create a top-level comment or reply."""
    try:
        result = create_lecture_comment(session, lecture_id, body, principal, parent_id)
        return result
    except Exception as e:
        if isinstance(e, JSONResponse):
            return e
        raise


@router.put(
    "/{lecture_id}/comments/{comment_id}",
    response_model=LectureCommentOut,
    summary="Edit own comment (author or staff)",
)
def edit_comment(
    session: DbSession,
    principal: CurrentUser,
    lecture_id: str = Path(..., description="Lecture ID"),
    comment_id: str = Path(..., description="Comment ID"),
    *,
    body: str = Body(..., min_length=1, max_length=2000),
):
    """Edit own comment.  Staff can edit any comment."""
    try:
        result = update_lecture_comment(session, comment_id, body, principal)
        return result
    except Exception as e:
        if isinstance(e, JSONResponse):
            return e
        raise


@router.delete(
    "/{lecture_id}/comments/{comment_id}",
    summary="Delete own comment (author or staff)",
)
def delete_comment(
    session: DbSession,
    principal: CurrentUser,
    lecture_id: str = Path(..., description="Lecture ID"),
    comment_id: str = Path(..., description="Comment ID"),
):
    """Soft-delete own comment.  Staff can delete any."""
    try:
        result = delete_lecture_comment(session, comment_id, principal)
        return result
    except Exception as e:
        if isinstance(e, JSONResponse):
            return e
# ---------------------------------------------------------------------------
# Progress / View tracking
# ---------------------------------------------------------------------------

@router.post(
    "/{lecture_id}/progress",
    summary="Record lecture playback progress",
)
def update_progress(
    session: DbSession,
    principal: CurrentUser,
    lecture_id: str = Path(..., description="Lecture ID"),
    *,
    progress: ProgressUpdate = Body(...),
):
    """Record playback position and completion status."""
    try:
        record_lecture_view(
            session,
            lecture_id,
            principal,
            position_seconds=progress.position_seconds,
            completed=progress.completed,
        )
        return {"status": "ok"}
    except Exception as e:
        if isinstance(e, JSONResponse):
            return e
        raise


@router.get(
    "/{lecture_id}/progress",
    response_model=ProgressRead,
    summary="Get own progress on a lecture",
)
def my_progress(
    session: DbSession,
    principal: CurrentUser,
    lecture_id: str = Path(..., description="Lecture ID"),
):
    """Return the authenticated user's progress row for this lecture."""
    try:
        result = get_my_progress(session, lecture_id, principal)
        if result is None:
            return ProgressRead(
                id="",
                user_id=str(principal.id),
                position_seconds=None,
                completed=False,
                watched_at=None,
            )
        return result
    except Exception as e:
        if isinstance(e, JSONResponse):
            return e
# ---------------------------------------------------------------------------
# Save / Unsaved
# ---------------------------------------------------------------------------

@router.post(
    "/{lecture_id}/save",
    response_model=LectureSaveOut,
    summary="Save or unsave a lecture",
)
def save_lecture(
    session: DbSession,
    principal: CurrentUser,
    lecture_id: str = Path(..., description="Lecture ID"),
):
    """Idempotent save / unsave.  Second call removes the save."""
    try:
        result = toggle_lecture_save(session, lecture_id, principal)
        return result
    except Exception as e:
        if isinstance(e, JSONResponse):
            return e
        raise