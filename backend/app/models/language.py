"""``user_languages`` — languages a user speaks with proficiency levels.

Proficiency follows the CEFR-inspired four-level scale used throughout the
product: elementary, limited working, professional working, full professional.
One row per (user, language) pair — a language can be claimed once.
"""

from __future__ import annotations

from sqlalchemy import (
    ForeignKey,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class UserLanguage(TimestampMixin, UUIDPrimaryKeyMixin, Base):
    """One language claim per user, one row per (user, language) pair."""

    __tablename__ = "user_languages"
    __table_args__ = (
        UniqueConstraint("user_id", "language", name="uq_user_languages_user_id_language"),
        {
            "comment": "Languages a user speaks, with proficiency and native flag.",
        },
    )

    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    language: Mapped[str] = mapped_column(String(100), nullable=False)
    #: CEFR-inspired proficiency: elementary | limited_working | professional_working | full_professional | native
    proficiency: Mapped[str] = mapped_column(String(40), nullable=False)
    is_native: Mapped[bool] = mapped_column(
        nullable=False, server_default="false", default=False
    )
