"""Language read/write models.

Proficiency follows a CEFR-inspired four-level scale plus a native designation.
One row per (user, language) pair — a language can be claimed once.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class LanguageRead(BaseModel):
    """One language claim as returned by ``GET /profile/languages``."""

    model_config = ConfigDict(extra="forbid")

    id: str
    language: str
    proficiency: str
    is_native: bool
    created_at: str
    updated_at: str


class LanguageCreate(BaseModel):
    """``POST /profile/languages``."""

    model_config = ConfigDict(extra="forbid")

    language: str = Field(min_length=1, max_length=100)
    proficiency: str = Field(min_length=1, max_length=40)
    is_native: bool = False


class LanguageUpdate(BaseModel):
    """``PATCH /profile/languages/{id}``."""

    model_config = ConfigDict(extra="forbid")

    language: str | None = Field(default=None, min_length=1, max_length=100)
    proficiency: str | None = Field(default=None, min_length=1, max_length=40)
    is_native: bool | None = None


#: The four CEFR-inspired proficiency levels, in ascending order. Closed set so
#: the client and server can never disagree about what a level means.
LANGUAGE_PROFICIENCIES: tuple[str, ...] = (
    "elementary",
    "limited_working",
    "professional_working",
    "full_professional",
    "native",
)
