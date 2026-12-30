"""Academic and professional award read/write models.

An award is distinct from an ``achievement``: it carries a verification URL, an
optional supporting document, an issuing organisation, and a verification status
that is server-owned. Achievements are self-declared; awards are claims the
issuer can back.
"""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.url_safety import validate_public_url

#: The two visibility values an award may carry. A closed literal so a client
#: cannot store an arbitrary string that the public-profile filter would then
#: have to guess about.
AwardVisibility = Literal["public", "private"]


class AwardRead(BaseModel):
    """One award as returned by ``GET /profile/awards``."""

    model_config = ConfigDict(extra="forbid")

    id: str
    title: str
    issuing_organization: str
    description: str | None = None
    award_date: str | None = None
    category: str
    credential_id: str | None = None
    verification_url: str | None = None
    supporting_document_media_id: str | None = None
    visibility: str
    verification_status: str
    verified_at: str | None = None
    verified_by: str | None = None
    created_at: str
    updated_at: str


class AwardCreate(BaseModel):
    """``POST /profile/awards``."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=200)
    issuing_organization: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    award_date: date | None = None
    category: str = Field(min_length=1, max_length=50)
    credential_id: str | None = Field(default=None, max_length=120)
    verification_url: str | None = Field(default=None, max_length=2000)
    supporting_document_media_id: str | None = Field(default=None, max_length=36)
    visibility: AwardVisibility = "public"

    @field_validator("verification_url")
    @classmethod
    def _url_is_public(cls, value: str | None) -> str | None:
        return validate_public_url(value)


class AwardUpdate(BaseModel):
    """``PATCH /profile/awards/{id}`` — client-writable fields only."""

    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=200)
    issuing_organization: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    award_date: date | None = None
    category: str | None = Field(default=None, min_length=1, max_length=50)
    credential_id: str | None = Field(default=None, max_length=120)
    verification_url: str | None = Field(default=None, max_length=2000)
    supporting_document_media_id: str | None = Field(default=None, max_length=36)
    visibility: AwardVisibility | None = None

    @field_validator("verification_url")
    @classmethod
    def _url_is_public(cls, value: str | None) -> str | None:
        return validate_public_url(value)


class AwardVerificationRequest(BaseModel):
    """``POST /profile/awards/{id}/verify-request`` — ask the issuer to verify.

    The service decides whether a verification can proceed; the client only asks.
    """

    model_config = ConfigDict(extra="forbid")
