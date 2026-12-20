"""Catalogue reads for the unified lecture list — published lectures only.

A lecture is visible to a candidate when its parent course is published, its own
status is ``published``, and a self-hosted video is ``ready`` to stream. Draft and
unpublished lectures (and their courses) are excluded by the SQL filters, so the
candidate catalogue can never leak them.
"""

from __future__ import annotations

from sqlalchemy import and_, select
from sqlalchemy.orm import selectinload

from app.models import Course, CourseLecture, CourseSection
from app.models.enums import CourseStatus, CourseVisibility, LectureStatus, LectureKind
from app.schemas.lectures import LectureListParams, LectureOut, LectureInstructorOut
from app.models import User


def _lecture_out(row) -> LectureOut:
    """Build the wire shape from a joined lecture/course row."""

    course = row[0]
    lecture = row[1]

    return LectureOut(
        id=lecture.id,
        title=lecture.title,
        description=lecture.description,
        course_id=lecture.section.course_id,
        category=course.category,
        skill_level=course.skill_level,
        language=lecture.language,
        difficulty=lecture.difficulty,
        tags=lecture.tags,
        duration_seconds=lecture.duration_seconds,
        is_preview=lecture.is_preview,
        status=lecture.status.value,
        processing_status=lecture.processing_status,
        source_type=lecture.source_type,
        provider=lecture.provider,
        provider_video_id=lecture.provider_video_id,
        external_url=lecture.external_url,
        media_id=lecture.media_id,
        thumbnail_media_id=lecture.thumbnail_media_id,
        course_title=course.title,
        instructor=(
            LectureInstructorOut(
                id=course.creator.id,
                name=course.creator.name,
                public_id=course.creator.public_id,
            )
            if course.creator
            else None
        ),
        kind=lecture.kind,
    )


def _base_query():
    """Courses + their published, ready lectures, in a deterministic order."""

    return (
        select(Course, CourseLecture)
        .join(Course.course_sections)
        .join(CourseSection.lectures)
        .options(selectinload(Course.creator))
        .where(
            Course.status == CourseStatus.PUBLISHED,
            Course.visibility == CourseVisibility.PUBLIC,
            CourseLecture.status == LectureStatus.PUBLISHED,
            CourseLecture.processing_status == "ready",
        )
        .order_by(
            CourseLecture.section.course_id,
            CourseLecture.position,
            CourseLecture.id,
        )
    )


def _clean_query(query, params: LectureListParams):
    """Apply catalogue filters to a base lecture/course query."""

    if params.q:
        like = f"%{params.q}%"
        query = query.where(
            and_(
                CourseLecture.title.ilike(like),
                CourseLecture.description.ilike(like),
            )
        )
    if params.category:
        query = query.where(Course.category == params.category)
    if params.course_id:
        query = query.where(CourseSection.course_id == params.course_id)
    if params.instructor_id is not None:
        query = query.where(Course.creator_id == params.instructor_id)
    if params.source_type:
        query = query.where(CourseLecture.source_type == params.source_type)
    return query


def list_published_lectures(
    session, params: LectureListParams
) -> list[LectureOut]:
    """Return published lectures matching the catalogue filters."""

    query = _base_query()
    query = _clean_query(query, params)
    rows = session.execute(query).scalars().all()
    return [_lecture_out(row) for row in rows]


def get_lecture(session, lecture_id: str):
    """Fetch one lecture by id with its holding course, if visible."""

    import uuid

    try:
        uuid_value = uuid.UUID(str(lecture_id))
    except (ValueError, AttributeError):
        return None

    statement = (
        select(Course, CourseLecture)
        .join(Course.course_sections)
        .join(CourseSection.lectures)
        .where(CourseLecture.id == uuid_value)
        .where(CourseLecture.status == LectureStatus.PUBLISHED)
        .where(CourseLecture.processing_status == "ready")
        .where(Course.status == CourseStatus.PUBLISHED)
        .where(Course.visibility == CourseVisibility.PUBLIC)
        .options(selectinload(Course.creator))
    )
    row = session.execute(statement).scalars().first()
    return _lecture_out(row) if row else None

def create_external_lecture(
    session,
    lecturer_id,
    title: str,
    external_url: str,
    external_video_id: str,
    provider: str,
    language: str | None = None,
    difficulty: str | None = None,
    tags: list[str] | None = None,
):
    """Create a draft external lecture row."""

    from app.models import Course, CourseLecture, CourseSection
    from app.models.enums import LectureStatus, LectureKind
    from sqlalchemy import select
    import uuid

    statement = (
        select(Course)
        .where(Course.creator_id == lecturer_id)
        .order_by(Course.created_at.desc())
    )
    course = session.execute(statement).scalars().first()
    if course is None:
        raise ApiError(
            status_code=400,
            code=ErrorCode.BAD_REQUEST,
            message="Create a course first before adding lectures.",
        )

    section_statement = (
        select(CourseSection)
        .where(CourseSection.course_id == course.id)
        .order_by(CourseSection.position)
    )
    section = session.execute(section_statement).scalars().first()
    if section is None:
        raise ApiError(
            status_code=400,
            code=ErrorCode.BAD_REQUEST,
            message="Add a section to the course before adding lectures.",
        )

    lecture = CourseLecture(
        section_id=section.id,
        title=title,
        description=None,
        position=0,
        kind=LectureKind.EXTERNAL_VIDEO,
        source_type="youtube" if provider == "youtube" else "external_embed",
        provider=provider,
        provider_video_id=external_video_id,
        processing_status="ready",
        media_id=None,
        external_url=external_url,
        duration_seconds=None,
        is_preview=False,
        status=LectureStatus.DRAFT,
        language=language,
        difficulty=difficulty,
        tags=tags or [],
        thumbnail_media_id=None,
    )
    session.add(lecture)
    session.commit()
    session.refresh(lecture)
    return lecture


def publish_lecture(session, lecture_id: str):
    """Publish a draft lecture. Returns the updated LectureOut."""

    from app.models import CourseLecture
    from app.models.enums import LectureStatus
    import uuid

    try:
        key = uuid.UUID(str(lecture_id))
    except (ValueError, AttributeError):
        raise ApiError(status_code=404, code=ErrorCode.NOT_FOUND, message="Lecture not found.")

    lecture = session.get(CourseLecture, key)
    if lecture is None:
        raise ApiError(status_code=404, code=ErrorCode.NOT_FOUND, message="Lecture not found.")

    if lecture.source_type == "self_hosted" and lecture.processing_status != "ready":
        raise ApiError(
            status_code=409,
            code=ErrorCode.CONFLICT,
            message="This video is still processing.",
        )

    lecture.status = LectureStatus.PUBLISHED
    session.add(lecture)
    session.commit()
    session.refresh(lecture)
    return get_lecture(session, lecture_id)


def unpublish_lecture(session, lecture_id: str):
    from app.models import CourseLecture
    from app.models.enums import LectureStatus
    import uuid

    try:
        key = uuid.UUID(str(lecture_id))
    except (ValueError, AttributeError):
        raise ApiError(status_code=404, code=ErrorCode.NOT_FOUND, message="Lecture not found.")

    lecture = session.get(CourseLecture, key)
    if lecture is None:
        raise ApiError(status_code=404, code=ErrorCode.NOT_FOUND, message="Lecture not found.")
    lecture.status = LectureStatus.DRAFT
    session.add(lecture)
    session.commit()
    session.refresh(lecture)
    return get_lecture(session, lecture_id)


def archive_lecture(session, lecture_id: str):
    from app.models import CourseLecture
    from app.models.enums import LectureStatus
    import uuid

    try:
        key = uuid.UUID(str(lecture_id))
    except (ValueError, AttributeError):
        raise ApiError(status_code=404, code=ErrorCode.NOT_FOUND, message="Lecture not found.")

    lecture = session.get(CourseLecture, key)
    if lecture is None:
        raise ApiError(status_code=404, code=ErrorCode.NOT_FOUND, message="Lecture not found.")
    lecture.status = LectureStatus.DRAFT
    session.add(lecture)
    session.commit()
    session.refresh(lecture)
    return get_lecture(session, lecture_id)


def delete_lecture(session, lecture_id: str):
    from app.models import CourseLecture, MediaAsset
    from app.services.storage import video_storage
    import uuid

    try:
        key = uuid.UUID(str(lecture_id))
    except (ValueError, AttributeError):
        raise ApiError(status_code=404, code=ErrorCode.NOT_FOUND, message="Lecture not found.")

    lecture = session.get(CourseLecture, key)
    if lecture is None:
        raise ApiError(status_code=404, code=ErrorCode.NOT_FOUND, message="Lecture not found.")

    if lecture.media_id:
        media = session.get(MediaAsset, lecture.media_id)
        if media is not None and media.storage_key:
            video_storage.delete_object(media.storage_key)
    session.delete(lecture)
    session.commit()
    return None
