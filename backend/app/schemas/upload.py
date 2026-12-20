"""Request/response models for resumable lecture-video uploads.

The 1 GB ceiling is expressed once here via the shared
``settings.video_max_bytes`` and enforced at session creation, per chunk, and at
finalize. Nothing in this module reads or writes a whole file.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.core.config import get_settings

_settings = get_settings()


class UploadSessionCreate(BaseModel):
    """``POST /lecture-uploads`` — start a resumable upload session."""

    model_config = ConfigDict(extra="forbid")

    original_filename: str = Field(min_length=1, max_length=300)
    mime_type: str = Field(min_length=1, max_length=100)
    total_size: int = Field(ge=1)


class UploadPartOut(BaseModel):
    """The recorded result of one uploaded chunk."""

    model_config = ConfigDict(extra="forbid")

    part_number: int
    size_bytes: int
    checksum: str


class UploadSessionOut(BaseModel):
    """``POST /lecture-uploads`` response: where and how to upload."""

    model_config = ConfigDict(extra="forbid")

    upload_id: str
    #: Bytes per chunk. The client should split the file accordingly.
    chunk_size: int
    #: Maximum total bytes for one lecture video.
    max_bytes: int
    #: When the session expires and its staged parts are reaped.
    expires_at: datetime


class UploadComplete(BaseModel):
    """``POST /lecture-uploads/{id}/complete`` — assemble and verify."""

    model_config = ConfigDict(extra="forbid")

    #: Part numbers the client believes it uploaded, in order.
    parts: list[int]
    #: Overall MD5 of the concatenated file, for end-to-end integrity.
    total_checksum: str | None = None

    # --- lecture metadata (stored with the created lecture record) -----------
    course_id: uuid.UUID
    section_id: uuid.UUID
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    position: int = Field(ge=0)
    language: str | None = Field(default=None, max_length=20)
    difficulty: str | None = Field(default=None, max_length=20)
    tags: list[str] = Field(default_factory=list)
    is_preview: bool = False


class UploadStatusOut(BaseModel):
    """``GET /lecture-uploads/{id}`` — current session state."""

    model_config = ConfigDict(extra="forbid")

    upload_id: str
    status: Literal[
        "pending_upload", "uploading", "uploaded", "validating",
        "processing", "generating_thumbnail", "ready", "failed", "cancelled",
    ]
    total_size: int | None
    received_parts: list[int]
    lecture_id: str | None
    error: str | None


#: The single authoritative ceiling, mirrored by the client and published in
#: ``GET /media`` so the picker never hard-codes a copy.
MAX_VIDEO_BYTES = _settings.video_max_bytes
