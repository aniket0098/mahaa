"""``user_cover_images`` — one cover/banner image per account.

A cover image is a media asset the account points at for display behind the
profile header. It is distinct from the avatar: it carries no identity meaning,
is purely decorative, and follows the same authenticated-media access rules as
any other ``media_assets`` row.

Ownership is enforced by the media layer: ``media_assets.owner_id`` is the
caller, and a cover pointer on ``users`` simply references an asset the caller
already owns.
"""

from __future__ import annotations

from sqlalchemy import ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class UserCoverImage(TimestampMixin, Base):
    """One cover image per user, keyed by user_id as PK+FK (1:1)."""

    __tablename__ = "user_cover_images"
    __table_args__ = (
        {"comment": "One cover image per account. user_id is both PK and FK."},
    )

    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    #: Points at ``media_assets.id``. SET NULL on asset deletion so the
    #: account keeps its cover slot but renders the default band.
    cover_media_id: Mapped[str | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("media_assets.id", ondelete="SET NULL"),
        nullable=True,
    )
