"""Request/response models for lecture engagement (likes, comments, saves, progress)."""

from __future__ import annotations

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, ConfigDict


class LectureLikeOut(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    user_id: str
    created_at: datetime


class LectureCommentAuthorOut(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    name: str
    public_id: str


class LectureCommentBase(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


class LectureCreateComment(LectureCommentBase):
    model_config = ConfigDict(extra="forbid")


class LectureCommentOut(LectureCommentBase):
    model_config = ConfigDict(frozen=True)

    id: str
    user: LectureCommentAuthorOut
    parent_id: Optional[str] = None
    depth: int = 0
    created_at: datetime
    is_removed: bool = False


class LectureCommentThreadOut(BaseModel):
    model_config = ConfigDict(frozen=True)

    comments: List[LectureCommentOut]
    total: int
    page: int = 1
    page_size: int = 20
    total_pages: int = 1


class ProgressUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    position_seconds: Optional[int] = Field(default=None, ge=0)
    completed: bool = False


class ProgressRead(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    user_id: str
    position_seconds: Optional[int]
    completed: bool
    watched_at: datetime


class LectureSaveOut(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    lecture_id: str
    saved_at: datetime


class LectureEngagementFilters(BaseModel):
    model_config = ConfigDict(extra="forbid")

    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)