"""Pluggable storage for self-hosted lecture videos.

The interface is intentionally narrow: store a multipart upload in bounded
chunks, finalize it into a single addressable object, and stream that object
back with byte ranges. No implementation detail (directory layout, bucket name,
presigning) leaks into the routes or services that use it.

Two backends ship with this phase:

* :class:`LocalVideoStorage` — files on this machine. Free, works for the
  physical-device dev build, but not durable across an ephemeral redeploy.
* :class:`S3VideoStorage` — an S3-compatible bucket (Cloudflare R2, MinIO, or
  AWS). Production-ready; enabled by setting ``video_storage_kind = "s3"`` plus
  the ``S3_*`` settings.

The backend is chosen once at boot from settings, so route code never branches
on it.
"""

from __future__ import annotations

import abc
from dataclasses import dataclass
from typing import BinaryIO, Iterator


@dataclass(frozen=True)
class PartWriteResult:
    """The recorded result of writing one chunk.

    ``checksum`` is the MD5 of the part's bytes, used on finalize to detect a
    corrupted or truncated chunk without re-reading the whole upload.
    """

    part_number: int
    size_bytes: int
    checksum: str


@dataclass(frozen=True)
class Stream:
    """An open byte stream of a finished object, with its total size.

    Callers read from ``stream`` in bounded chunks and must close it. ``size``
    lets the HTTP layer advertise ``Content-Length`` and honor ``Range``.
    """

    stream: BinaryIO
    size: int


class VideoStorage(abc.ABC):
    """Store and stream self-hosted lecture videos without ever loading a whole
    file into RAM."""

    @abc.abstractmethod
    def write_part(
        self, upload_id: str, part_number: int, data: Iterator[bytes]
    ) -> PartWriteResult:
        """Write one chunk of an in-progress upload to durable(ish) storage.

        ``data`` yields bounded byte chunks. Implementations must stream them to
        disk/object storage and never concatenate the whole upload in memory.
        Returns the part's size and checksum so the client can retry a single
        bad chunk instead of the whole file.
        """
        raise NotImplementedError

    @abc.abstractmethod
    def complete_upload(
        self, upload_id: str, parts: list[PartWriteResult]
    ) -> str:
        """Assemble the uploaded parts into one object and return its storage
        key. Called once all chunks have been written and verified.

        Implementations may delete the staging parts after assembling the final
        object. Raises if any part is missing or its checksum no longer matches.
        """
        raise NotImplementedError

    @abc.abstractmethod
    def open_stream(self, storage_key: str, start: int | None = None) -> Stream:
        """Open a finished object for streaming.

        ``start`` is the first byte to serve (honoring HTTP ``Range``). Returns
        the stream and the object's total size. Raises ``FileNotFoundError`` if
        the object does not exist.
        """
        raise NotImplementedError

    @abc.abstractmethod
    def object_size(self, storage_key: str) -> int:
        """Total size in bytes of a finished object."""

    @abc.abstractmethod
    def delete_object(self, storage_key: str) -> None:
        """Drop a finished object. Safe to call on a missing key."""

    @abc.abstractmethod
    def abort_upload(self, upload_id: str) -> None:
        """Discard all staged parts for an upload, e.g. on cancel or expiry."""
