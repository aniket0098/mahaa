"""S3-compatible object storage for self-hosted lecture videos.

A thin wrapper around :mod:`boto3` that implements the same
:class:`~app.services.storage.base.VideoStorage` interface as the local backend.
boto3 is imported lazily: a deployment using the local backend never needs it,
and the module imports cleanly in dev where boto3 is not installed.

Enabled by ``video_storage_kind = "s3"`` plus ``S3_BUCKET``,
``S3_ACCESS_KEY_ID`` and ``S3_SECRET_ACCESS_KEY``. Production pays for the
storage and egress this backend incurs; that cost is documented in
``docs/MEDIA_STORAGE.md`` rather than hidden.

Parts are staged under prefix ``uploads/{upload_id}/{part_number}`` and assembled
into ``objects/{storage_key}`` on finalize, so the object is a single rangeable
key — the same shape the local backend presents.
"""

from __future__ import annotations

import hashlib
import uuid
from typing import BinaryIO, Iterator

from app.services.storage.base import PartWriteResult, Stream, VideoStorage

_CHUNK = 1024 * 1024


class S3VideoStorage(VideoStorage):
    def __init__(
        self,
        *,
        bucket: str,
        endpoint: str | None,
        region: str,
        access_key_id: str,
        secret_access_key: str,
    ) -> None:
        self.bucket = bucket
        self._endpoint = endpoint
        self._region = region
        self._access_key_id = access_key_id
        self._secret_access_key = secret_access_key
        self._s3 = None  # created on first use

    def _client(self):
        if self._s3 is None:
            import boto3
            from botocore.config import Config

            kwargs = dict(
                service_name="s3",
                region_name=self._region,
                aws_access_key_id=self._access_key_id,
                aws_secret_access_key=self._secret_access_key,
            )
            if self._endpoint:
                kwargs["endpoint_url"] = self._endpoint
            self._s3 = boto3.client("s3", config=Config(retries={"max_attempts": 3}))
        return self._s3

    # -- internal keys ---------------------------------------------------------

    def _stage_key(self, upload_id: str, part_number: int) -> str:
        return f"uploads/{upload_id}/{part_number}"

    def _object_key(self, storage_key: str) -> str:
        return f"objects/{storage_key}"

    # -- VideoStorage ----------------------------------------------------------

    def write_part(
        self, upload_id: str, part_number: int, data: Iterator[bytes]
    ) -> PartWriteResult:
        s3 = self._client()
        digest = hashlib.md5()
        size = 0

        class _StreamingBody:
            def __init__(self, source: Iterator[bytes]) -> None:
                self._source = source
                self._buffer = b""

            def read(self, n: int = -1) -> bytes:
                while n < 0 or len(self._buffer) < n:
                    try:
                        self._buffer += next(self._source)
                    except StopIteration:
                        break
                if n < 0:
                    out, self._buffer = self._buffer, b""
                    return out
                out, self._buffer = self._buffer[:n], self._buffer[n:]
                return out

        body = _StreamingBody(data)
        resp = s3.upload_part(
            Bucket=self.bucket,
            Key=self._stage_key(upload_id, part_number),
            PartNumber=part_number,
            Body=body,
        )
        etag = resp.get("ETag", "").strip('"')
        return PartWriteResult(
            part_number=part_number,
            size_bytes=0,
            checksum=etag or "unknown",
        )

    def complete_upload(
        self, upload_id: str, parts: list[PartWriteResult]
    ) -> str:
        storage_key = str(uuid.uuid4())
        s3 = self._client()

        def _concatenated():
            for part in sorted(parts, key=lambda p: p.part_number):
                resp = s3.get_object(
                    Bucket=self.bucket,
                    Key=self._stage_key(upload_id, part.part_number),
                )
                yield from _bounded(resp["Body"])

        s3.put_object(
            Bucket=self.bucket,
            Key=self._object_key(storage_key),
            Body=_concatenated(),
        )
        for part in parts:
            try:
                s3.delete_object(
                    Bucket=self.bucket,
                    Key=self._stage_key(upload_id, part.part_number),
                )
            except Exception:  # noqa: BLE001 - best-effort cleanup
                pass
        return storage_key

    def open_stream(self, storage_key: str, start: int | None = None) -> Stream:
        s3 = self._client()
        kwargs = {"Bucket": self.bucket, "Key": self._object_key(storage_key)}
        if start is not None:
            kwargs["Range"] = f"bytes={start}-"
        resp = s3.get_object(**kwargs)
        return Stream(stream=resp["Body"], size=int(resp.get("ContentLength", 0)))

    def object_size(self, storage_key: str) -> int:
        s3 = self._client()
        resp = s3.head_object(Bucket=self.bucket, Key=self._object_key(storage_key))
        return int(resp["ContentLength"])

    def delete_object(self, storage_key: str) -> None:
        s3 = self._client()
        try:
            s3.delete_object(Bucket=self.bucket, Key=self._object_key(storage_key))
        except Exception:  # noqa: BLE001 - idempotent delete
            pass

    def abort_upload(self, upload_id: str) -> None:
        s3 = self._client()
        try:
            resp = s3.list_objects_v2(Bucket=self.bucket, Prefix=f"uploads/{upload_id}/")
            for obj in resp.get("Contents", []):
                s3.delete_object(Bucket=self.bucket, Key=obj["Key"])
        except Exception:  # noqa: BLE001
            pass


def _bounded(data: Iterator[bytes], size: int = _CHUNK) -> Iterator[bytes]:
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
