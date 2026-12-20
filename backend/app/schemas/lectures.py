"""Request/response models for the unified lecture catalogue.

A published lecture is a single surface regardless of source: a self-hosted MAHAJOB
video, a YouTube embed, or an external embed. This schema carries the fields both
the candidate feed and the admin catalogue read off the same row.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import LectureKind


class LectureInstructorOut(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: uuid.UUID
    name: str
    public_id: str


class LectureSourceBase(BaseModel):
    """The lecture's source, one of hosted/youtube/external_embed."""

    model_config = ConfigDict(extra="forbid")

    source_type: Literal["self_hosted", "youtube", "external_embed"] | None = None
    provider: str | None = None
    provider_video_id: str | None = None
    external_url: str | None = None
    media_id: uuid.UUID | None = None


class LectureOut(LectureSourceBase):
    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID
    title: str
    description: str | None = None
    #: Owning course id (for course-scoped filtering/grouping).
    course_id: uuid.UUID | None = None
    category: str | None = None  # mirrors course category
    skill_level: Literal["beginner", "intermediate", "advanced", "expert"] | None = None
    language: str | None = None
    difficulty: str | None = None
    tags: list[str] | None = None
    duration_seconds: int | None = None
    is_preview: bool = False
    status: Literal["draft", "published"] = "draft"
    processing_status: Literal[
        "pending_upload", "uploading", "uploaded", "validating", "processing",
        "generating_thumbnail", "ready", "failed", "cancelled",
    ] | None = None
    thumbnail_media_id: uuid.UUID | None = None
    course_title: str | None = None  # denormalised title for the feed card
    instructor: LectureInstructorOut | None = None
    kind: LectureKind | None = None


class LectureListParams(BaseModel):
    """``GET /lectures`` filter surface."""

    model_config = ConfigDict(extra="forbid")

    q: str | None = Field(default=None, max_length=200)
    category: str | None = Field(default=None, max_length=80)
    topic: str | None = Field(default=None, max_length=80)
    course_id: uuid.UUID | None = None
    instructor_id: uuid.UUID | None = None
    source_type: Literal["self_hosted", "youtube", "external_embed"] | None = None
    status: Literal["draft", "published"] | None = "published"
    page: int = Field(default=1, ge=1, le=10_000)
    page_size: int = Field(default=20, ge=1, le=100)
