"""Cover image read/write models.

A cover image is a media asset the account points at for display behind the
profile header. It carries no identity meaning — purely decorative — and follows
the same authenticated-media access rules as any other ``media_assets`` row.

The pointer lives in ``user_cover_images`` (1:1 with ``users`` via ``user_id``),
and references ``media_assets.id``.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict


class CoverImageRead(BaseModel):
    """``GET /profile/cover`` — the stored cover, if any."""

    model_config = ConfigDict(extra="forbid")

    id: str | None = None
    media_id: str | None = None
    served_at: str | None = None
    mime_type: str | None = None
    size_bytes: int | None = None


class CoverImageUpdate(BaseModel):
    """``PUT /profile/cover`` — point the account at an asset it already owns.

    ``media_id`` is the id of a ``media_assets`` row the caller uploaded. The
    service proves ownership before storing the pointer.
    """

    model_config = ConfigDict(extra="forbid")

    media_id: str | None = None


class CoverImageRemove(BaseModel):
    """``DELETE /profile/cover`` — clear the pointer, keep the asset."""

    model_config = ConfigDict(extra="forbid")
