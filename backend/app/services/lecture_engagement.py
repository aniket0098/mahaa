from __future__ import annotations

import uuid

from sqlalchemy import and_, func, select
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUser, DbSession
from app.models import CourseLecture, LectureLike, LectureComment, LectureView, SavedItem, User
from app.models.enums import LectureStatus
from app.schemas.lecture_engagement import (
    LectureLikeOut,
    LectureCommentOut,
    LectureCommentThreadOut,
    ProgressUpdate,
    ProgressRead,
    LectureSaveOut,
    LectureEngagementFilters,
)
from app.services import lectures as lecture_svc
from app.services.lectures import get_lecture, publish_lecture, unpublish_lecture, archive_lecture


# ---------------------------------------------------------------------------
# Likes
# ---------------------------------------------------------------------------


def toggle_lecture_like(session, lecture_id: str, user: CurrentUser) -> LectureLikeOut:
    """Idempotent like / unlike.  Returns the like row (or the deleted row)."""

    # Ensure lecture is published and visible
    lecture = get_lecture(session, lecture_id)
    if lecture is None:
        from fastapi.responses import JSONResponse
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Lecture not found."}},
        )

    # Check visibility: candidate sees only published + ready; staff sees all
    is_staff = user.role in ("admin", "college")
    if not is_staff and lecture.status != LectureStatus.PUBLISHED:
        from fastapi.responses import JSONResponse
        return JSONResponse(
            status_code=403,
            content={"error": {"code": "forbidden", "message": "Lecture not visible."}},
        )
    if not is_staff and lecture.processing_status != "ready" and lecture.source_type == "self_hosted":
        from fastapi.responses import JSONResponse
        return JSONResponse(
            status_code=403,
            content={"error": {"code": "forbidden", "message": "Lecture not ready for playback."}},
        )

    # Idempotent toggle
    existing = session.execute(
        select(LectureLike).where(
            LectureLike.lecture_id == uuid.UUID(lecture_id),
            LectureLike.user_id == user.id,
        )
    ).scalar_one_or_none()

    if existing:
        session.delete(existing)
        session.commit()
        return LectureLikeOut(
            id=str(existing.id),
            user_id=str(existing.user_id),
            created_at=existing.created_at,
        )
    else:
        new_like = LectureLike(
            user_id=user.id,
            lecture_id=uuid.UUID(lecture_id),
        )
        session.add(new_like)
        session.commit()
        session.refresh(new_like)
        return LectureLikeOut(
            id=str(new_like.id),
            user_id=str(new_like.user_id),
            created_at=new_like.created_at,
        )
def toggle_lecture_save(session, lecture_id: str, user: CurrentUser) -> LectureSaveOut:
    """Idempotent save / unsave.  Uses the existing ``saved_items`` table."""

    lecture = get_lecture(session, lecture_id)
    if lecture is None:
        from fastapi.responses import JSONResponse
        from app.schemas.lecture_engagement import LectureSaveOut

        return LectureSaveOut(
            id="",
            lecture_id=lecture_id,
            saved_at=None,
        )

    is_staff = user.role in ("admin", "college")
    if not is_staff and lecture.status != LectureStatus.PUBLISHED:
        from fastapi.responses import JSONResponse

        return LectureSaveOut(
            id="",
            lecture_id=lecture_id,
            saved_at=None,
        )
    if not is_staff and lecture.processing_status != "ready" and lecture.source_type == "self_hosted":
        from fastapi.responses import JSONResponse

        return LectureSaveOut(
            id="",
            lecture_id=lecture_id,
            saved_at=None,
        )

    # Check if already saved
    existing = session.execute(
        select(SavedItem).where(
            and_(
                SavedItem.user_id == user.id,
                SavedItem.lecture_id == uuid.UUID(lecture_id),
            )
        )
    ).scalar_one_or_none()

    if existing:
        session.delete(existing)
        session.commit()
        return LectureSaveOut(
            id=str(existing.id),
            lecture_id=lecture_id,
            saved_at=existing.saved_at,
        )
    else:
        new_save = SavedItem(
            user_id=user.id,
            lecture_id=uuid.UUID(lecture_id),
        )
        session.add(new_save)
        session.commit()
        session.refresh(new_save)
        return LectureSaveOut(
            id=str(new_save.id),
            lecture_id=lecture_id,
            saved_at=new_save.saved_at,
        )
def record_lecture_view(
    session,
    lecture_id: str,
    user: CurrentUser,
    position_seconds: int | None = None,
    completed: bool = False,
) -> LectureView:
    """Upsert a lecture view / progress row.

    Creates or updates the ``lecture_views`` row for ``(user, lecture)``.
    The view is created on first watch and then upserted on every progress
    message.
    """

    lecture = get_lecture(session, lecture_id)
    if lecture is None:
        from fastapi.responses import JSONResponse
        from app.schemas.lecture_engagement import ProgressRead

        return ProgressRead(
            id="",
            user_id=str(user.id),
            position_seconds=None,
            completed=False,
            watched_at=None,
        )

    is_staff = user.role in ("admin", "college")
    if not is_staff and lecture.status != LectureStatus.PUBLISHED:
        from fastapi.responses import JSONResponse

        return ProgressRead(
            id="",
            user_id=str(user.id),
            position_seconds=None,
            completed=False,
            watched_at=None,
        )
    if not is_staff and lecture.processing_status != "ready" and lecture.source_type == "self_hosted":
        from fastapi.responses import JSONResponse

        return ProgressRead(
            id="",
            user_id=str(user.id),
            position_seconds=None,
            completed=False,
            watched_at=None,
        )

    # Upsert
    stmt = (
        insert(LectureView)
        .values(
            user_id=user.id,
            lecture_id=uuid.UUID(lecture_id),
            position_seconds=position_seconds,
            completed=completed,
        )
        .on_conflict_do_update(
            set_={
                "position_seconds": position_seconds,
                "completed": completed,
                "watched_at": func.now(),
            },
            index_elements=["user_id", "lecture_id"],
        )
    )
    result = session.execute(stmt)
    session.commit()

    # Return the row as reflected
    row = session.execute(
        select(LectureView).where(
            and_(
                LectureView.user_id == user.id,
                LectureView.lecture_id == uuid.UUID(lecture_id),
            )
        )
    ).scalar_one()
    return row


def get_my_progress(session, lecture_id: str, user: CurrentUser) -> ProgressRead | None:
    """Return the progress row for the authenticated user + lecture."""

    lecture = get_lecture(session, lecture_id)
    if lecture is None:
        return None

    row = session.execute(
        select(LectureView).where(
            and_(
                LectureView.user_id == user.id,
                LectureView.lecture_id == uuid.UUID(lecture_id),
            )
        )
    ).scalar_one_or_none()

    if row is None:
        return None

    return ProgressRead(
        id=str(row.id),
        user_id=str(row.user_id),
        position_seconds=row.position_seconds,
        completed=row.completed,
        watched_at=row.watched_at,
    )
def delete_lecture_comment(
    session,
    comment_id: str,
    user: CurrentUser,
) -> dict:
    """Soft-delete own comment (or staff)."""

    comment = session.get(LectureComment, uuid.UUID(comment_id))
    if comment is None:
        from fastapi.responses import JSONResponse

        return {"deleted": False}

    is_owner = comment.user_id == user.id
    is_staff = user.role in ("admin", "college")

    if not is_owner and not is_staff:
        from fastapi.responses import JSONResponse

        return {"deleted": False}

    comment.is_removed = True
    comment.body = "[comment removed]"
    session.add(comment)
    session.commit()
    return {"deleted": True}
def update_lecture_comment(
    session,
    comment_id: str,
    body: str,
    user: CurrentUser,
) -> LectureCommentOut:
    """Edit own comment only.  Staff can edit any comment."""

    comment = session.get(LectureComment, uuid.UUID(comment_id))
    if comment is None:
        from fastapi.responses import JSONResponse

        return LectureCommentOut(
            id="",
            body="",
            user=LectureCommentAuthorOut(id="", name="", public_id=""),
            parent_id=None,
            depth=0,
            created_at=None,
            is_removed=False,
        )

    is_owner = comment.user_id == user.id
    is_staff = user.role in ("admin", "college")

    if not is_owner and not is_staff:
        from fastapi.responses import JSONResponse

        return LectureCommentOut(
            id="",
            body="",
            user=LectureCommentAuthorOut(id="", name="", public_id=""),
            parent_id=None,
            depth=0,
            created_at=None,
            is_removed=False,
        )

    comment.body = body
    session.add(comment)
    session.commit()
    session.refresh(comment)

    author = {
        "id": str(comment.user_id),
        "name": comment.user.name if comment.user else "Unknown",
        "public_id": comment.user.public_id if comment.user else "",
    }

    return LectureCommentOut(
        id=str(comment.id),
        body=comment.body,
        user=LectureCommentAuthorOut(**author),
        parent_id=str(comment.parent_id) if comment.parent_id else None,
        depth=0,
        created_at=comment.created_at,
        is_removed=comment.is_removed,
    )
def create_lecture_comment(
    session,
    lecture_id: str,
    body: str,
    user: CurrentUser,
    parent_id: str | None = None,
) -> LectureCommentOut:
    """Create a top-level or reply comment.  Author-only edit/delete later."""

    lecture = get_lecture(session, lecture_id)
    if lecture is None:
        from fastapi.responses import JSONResponse

        return LectureCommentOut(
            id="",
            body="",
            user=LectureCommentAuthorOut(id="", name="", public_id=""),
            parent_id=None,
            depth=0,
            created_at=None,
            is_removed=False,
        )

    is_staff = user.role in ("admin", "college")
    if not is_staff and lecture.status != LectureStatus.PUBLISHED:
        from fastapi.responses import JSONResponse

        return LectureCommentOut(
            id="",
            body="",
            user=LectureCommentAuthorOut(id="", name="", public_id=""),
            parent_id=None,
            depth=0,
            created_at=None,
            is_removed=False,
        )

    parent_id_uuid: uuid.UUID | None = None
    if parent_id:
        parent_uuid = uuid.UUID(parent_id)
        parent_exists = session.execute(
            select(LectureComment).where(
                and_(
                    LectureComment.id == parent_uuid,
                    LectureComment.lecture_id == uuid.UUID(lecture_id),
                )
            )
        ).scalar_one_or_none()
        if parent_exists is None:
            from fastapi.responses import JSONResponse

            return LectureCommentOut(
                id="",
                body=body,
                user=LectureCommentAuthorOut(id="", name="", public_id=""),
                parent_id=None,
                depth=0,
                created_at=None,
                is_removed=False,
            )
        parent_id_uuid = parent_uuid

    new_comment = LectureComment(
        lecture_id=uuid.UUID(lecture_id),
        user_id=user.id,
        body=body,
        parent_id=parent_id_uuid,
    )
    session.add(new_comment)
    session.commit()
    session.refresh(new_comment)

    author = {
        "id": str(new_comment.user_id),
        "name": new_comment.user.name if new_comment.user else "Unknown",
        "public_id": new_comment.user.public_id if new_comment.user else "",
    }

    return LectureCommentOut(
        id=str(new_comment.id),
        body=new_comment.body,
        user=LectureCommentAuthorOut(**author),
        parent_id=str(new_comment.parent_id) if new_comment.parent_id else None,
        depth=0,
        created_at=new_comment.created_at,
        is_removed=new_comment.is_removed,
    )
def list_lecture_comments(
    session,
    lecture_id: str,
    filters: LectureEngagementFilters,
    principal: CurrentUser,
) -> LectureCommentThreadOut:
    """Return top-level comments + reply count for a lecture."""

    lecture = get_lecture(session, lecture_id)
    if lecture is None:
        from fastapi.responses import JSONResponse

        return LectureCommentThreadOut(
            comments=[],
            total=0,
            page=filters.page,
            page_size=filters.page_size,
            total_pages=0,
        )

    is_staff = principal.role in ("admin", "college")
    if not is_staff and lecture.status != LectureStatus.PUBLISHED:
        from fastapi.responses import JSONResponse

        return LectureCommentThreadOut(
            comments=[],
            total=0,
            page=filters.page,
            page_size=filters.page_size,
            total_pages=0,
        )

    page = filters.page
    page_size = filters.page_size
    offset = (page - 1) * page_size

    total = session.execute(
        select(func.count(LectureComment.id))
        .where(
            and_(
                LectureComment.lecture_id == uuid.UUID(lecture_id),
                LectureComment.parent_id.is_(None),
                LectureComment.is_removed.is_(False),
            )
        )
    ).scalar_one()

    comments = session.execute(
        select(LectureComment)
        .where(
            and_(
                LectureComment.lecture_id == uuid.UUID(lecture_id),
                LectureComment.parent_id.is_(None),
                LectureComment.is_removed.is_(False),
            )
        )
        .order_by(LectureComment.created_at.desc())
        .offset(offset)
        .limit(page_size)
    ).scalars().all()

    author_map: dict[str, dict] = {}
    for c in comments:
        if str(c.user_id) not in author_map:
            author_map[str(c.user_id)] = {
                "id": str(c.user_id),
                "name": c.user.name if c.user else "Unknown",
                "public_id": c.user.public_id if c.user else "",
            }

    thread_comments: list[LectureCommentOut] = []
    for c in comments:
        thread_comments.append(
            LectureCommentOut(
                id=str(c.id),
                body=c.body,
                user=LectureCommentAuthorOut(
                    id=str(c.user_id),
                    name=author_map[str(c.user_id)]["name"],
                    public_id=author_map[str(c.user_id)]["public_id"],
                ),
                parent_id=str(c.parent_id) if c.parent_id else None,
                depth=0,
                created_at=c.created_at,
                is_removed=c.is_removed,
            )
        )

    return LectureCommentThreadOut(
        comments=thread_comments,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=max(1, (total + page_size - 1) // page_size),
    )