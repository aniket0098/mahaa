"""Storage backend selection for self-hosted lecture videos.

Builds the configured :class:`~app.services.storage.base.VideoStorage` once at
import time and re-exports it as :data:`video_storage`. Route and service code
imports that single instance and never branches on the backend kind.
"""

from __future__ import annotations

from app.core.config import get_settings

from .base import PartWriteResult, Stream, VideoStorage
from .local import LocalVideoStorage
from .s3 import S3VideoStorage

_settings = get_settings()


def _build() -> VideoStorage:
    kind = _settings.video_storage_kind
    if kind == "s3":
        if not _settings.video_storage_configured:
            raise RuntimeError(
                "video_storage_kind is 's3' but S3 bucket/credentials are not set. "
                "Set S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY, or use "
                "video_storage_kind = 'local'."
            )
        return S3VideoStorage(
            bucket=_settings.s3_bucket,
            endpoint=_settings.s3_endpoint or None,
            region=_settings.s3_region,
            access_key_id=_settings.s3_access_key_id,
            secret_access_key=_settings.s3_secret_access_key,
        )
    # ``local`` is the default and the only backend that works without any cloud
    # account, so anything unrecognized falls back to it rather than failing
    # closed on a developer's machine.
    return LocalVideoStorage(root_dir=_settings.video_storage_dir)


video_storage: VideoStorage = _build()

__all__ = [
    "PartWriteResult",
    "Stream",
    "VideoStorage",
    "video_storage",
]
