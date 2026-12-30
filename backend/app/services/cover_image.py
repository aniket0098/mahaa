"""Cover image service — set, replace, and remove the account's cover pointer.

A cover image is purely decorative: it carries no identity meaning, so there is
no verification, no issuer, and no category. It follows the same
authenticated-media access rules as any other ``media_assets`` row — the caller
must own the asset before the account can point at it.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError, ErrorCode
from app.models import MediaAsset, User, UserCoverImage
from app.schemas.cover_image import CoverImageRead, CoverImageUpdate


def _iso(value) -> str | None:
    return value.isoformat() if value is not None else None


def _cover_row(session: Session, user_id) -> UserCoverImage | None:
    return session.get(UserCoverImage, user_id)


def get_or_create_cover(session: Session, user_id) -> UserCoverImage:
    """The cover row, created empty on first access."""
    row = session.get(UserCoverImage, user_id)
    if row is None:
        row = UserCoverImage(user_id=user_id)
        session.add(row)
        session.commit()
        session.refresh(row)
    return row


def read_cover(session: Session, user_id) -> CoverImageRead | None:
    """The stored cover, or ``None`` when none is set.

    Returns a read model with just the pointer fields — the caller resolves
    `served_at` onto its own base URL, exactly as `GET /users/me` does for
    `avatar_url`.
    """
    row = _cover_row(session, user_id)
    if row is None or row.cover_media_id is None:
        return None

    asset = session.get(MediaAsset, row.cover_media_id)
    if asset is None:
        # The asset was deleted behind the account's back. Clear the dangling
        # pointer rather than serving a broken reference.
        row.cover_media_id = None
        session.add(row)
        session.commit()
        return None

    return CoverImageRead(
        id=str(row.id),
        media_id=str(asset.id),
        served_at=asset.served_at,
        mime_type=asset.mime_type,
        size_bytes=asset.size_bytes,
    )


def set_cover(
    session: Session, viewer: User, payload: CoverImageUpdate
) -> CoverImageRead:
    """``PUT /profile/cover`` — point the account at an asset it already owns.

    The asset is loaded with an ownership predicate, so another account's
    upload can never be referenced here. ``media_id: null`` clears the pointer
    (same outcome as ``DELETE``).
    """
    row = get_or_create_cover(session, viewer.id)

    media_id = None
    if payload.media_id is not None:
        from uuid import UUID

        asset_id = UUID(str(payload.media_id))
        asset = session.scalar(
            select(MediaAsset).where(
                MediaAsset.id == asset_id, MediaAsset.owner_id == viewer.id
            )
        )
        if asset is None:
            raise ApiError(
                status_code=404,
                code=ErrorCode.NOT_FOUND,
                message="That media file was not found or is not yours.",
            )
        media_id = asset_id

    row.cover_media_id = media_id
    session.add(row)
    session.commit()
    session.refresh(row)
    return read_cover(session, viewer.id) or CoverImageRead()


def remove_cover(session: Session, viewer: User) -> None:
    """``DELETE /profile/cover`` — clear the pointer, keep the asset.

    The bytes stay; they may be referenced elsewhere. The account simply stops
    pointing at them.
    """
    row = _cover_row(session, viewer.id)
    if row is not None:
        row.cover_media_id = None
        session.add(row)
        session.commit()
