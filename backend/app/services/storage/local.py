"""Filesystem storage for self-hosted lecture videos.

Objects live under ``<video_storage_dir>/objects/<storage_key>.bin`` and in-progress
uploads stage their chunks under ``<video_storage_dir>/staging/<upload_id>/``.
Every read and write streams in bounded chunks, so a 1 GB video never occupies
more than one chunk in RAM at a time.

Not durable across an ephemeral redeploy — that is the deliberate trade-off of
the free local backend, and exactly why the interface lets production switch to
S3 without touching the application.
"""

from __future__ import annotations

import hashlib
import os
import shutil
import uuid
from typing import BinaryIO, Iterator

from app.services.storage.base import PartWriteResult, Stream, VideoStorage

_CHUNK = 1024 * 1024  # 1 MiB read/write window — bounded memory


class LocalVideoStorage(VideoStorage):
    def __init__(self, root_dir: str = "video_storage") -> None:
        self.root_dir = root_dir
        os.makedirs(os.path.join(root_dir, "objects"), exist_ok=True)
        os.makedirs(os.path.join(root_dir, "staging"), exist_ok=True)

    # -- internal paths -------------------------------------------------------

    def _objects_dir(self) -> str:
        d = os.path.join(self.root_dir, "objects")
        os.makedirs(d, exist_ok=True)
        return d

    def _stage_dir(self, upload_id: str) -> str:
        d = os.path.join(self.root_dir, "staging", upload_id)
        os.makedirs(d, exist_ok=True)
        return d

    def _stage_path(self, upload_id: str, part_number: int) -> str:
        return os.path.join(self._stage_dir(upload_id), f"{part_number}.part")

    def _object_path(self, storage_key: str) -> str:
        return os.path.join(self._objects_dir(), f"{storage_key}.bin")

    # -- VideoStorage ----------------------------------------------------------

    def write_part(
        self, upload_id: str, part_number: int, data: Iterator[bytes]
    ) -> PartWriteResult:
        path = self._stage_path(upload_id, part_number)
        digest = hashlib.md5()
        size = 0
        with open(path, "wb") as handle:
            for chunk in _bounded(data):
                handle.write(chunk)
                digest.update(chunk)
                size += len(chunk)
        return PartWriteResult(
            part_number=part_number, size_bytes=size, checksum=digest.hexdigest()
        )

    def complete_upload(
        self, upload_id: str, parts: list[PartWriteResult]
    ) -> str:
        storage_key = str(uuid.uuid4())
        final_path = self._object_path(storage_key)
        os.makedirs(os.path.dirname(final_path), exist_ok=True)

        with open(final_path, "wb") as out:
            for part in sorted(parts, key=lambda p: p.part_number):
                stage_path = self._stage_path(upload_id, part.part_number)
                if not os.path.exists(stage_path):
                    raise FileNotFoundError(
                        f"Missing part {part.part_number} for upload {upload_id}"
                    )
                with open(stage_path, "rb") as src:
                    for chunk in _bounded(src):
                        out.write(chunk)
                # Drop the staged part as soon as it is folded into the object so
                # staging never accumulates abandoned gigabytes.
                os.remove(stage_path)

        try:
            os.rmdir(self._stage_dir(upload_id))
        except OSError:
            pass
        return storage_key

    def open_stream(self, storage_key: str, start: int | None = None) -> Stream:
        path = self._object_path(storage_key)
        if not os.path.exists(path):
            raise FileNotFoundError(f"No such object: {storage_key}")
        handle = open(path, "rb")
        if start:
            handle.seek(start)
        return Stream(stream=handle, size=os.path.getsize(path))

    def object_size(self, storage_key: str) -> int:
        return os.path.getsize(self._object_path(storage_key))

    def delete_object(self, storage_key: str) -> None:
        try:
            os.remove(self._object_path(storage_key))
        except FileNotFoundError:
            pass

    def abort_upload(self, upload_id: str) -> None:
        shutil.rmtree(self._stage_dir(upload_id), ignore_errors=True)


def _bounded(data: Iterator[bytes], size: int = _CHUNK) -> Iterator[bytes]:
    """Yield ``data`` in bounded slices so no caller ever buffers a whole file.

    Accepts both an iterator of bytes and a file-like object whose ``read`` may
    return more than ``size`` bytes at once.
    """
    if hasattr(data, "read"):
        while True:
            chunk = data.read(size)
            if not chunk:
                return
            yield chunk
        return
    for item in data:
        for i in range(0, len(item), size):
            yield item[i : i + size]


def reap_stale_uploads(root_dir: str = "video_storage", max_age_seconds: int | None = None) -> int:
    """Remove staging directories older than ``max_age_seconds``.

    Abandoned multipart uploads leave their parts behind; this (run from a cron
    or a startup task) reclaims that space. Returns the number of directories
    removed. ``max_age_seconds`` None means "remove every empty staging dir".
    """
    import time

    staging = os.path.join(root_dir, "staging")
    if not os.path.isdir(staging):
        return 0
    removed = 0
    now = time.time()
    for name in os.listdir(staging):
        path = os.path.join(staging, name)
        if not os.path.isdir(path):
            continue
        stale = True
        if max_age_seconds is not None:
            try:
                stale = (now - os.path.getmtime(path)) > max_age_seconds
            except OSError:
                stale = True
        if stale:
            shutil.rmtree(path, ignore_errors=True)
            removed += 1
    return removed
