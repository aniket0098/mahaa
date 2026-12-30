"""The v1 API router.

One place that decides what ``/api/v1`` serves. Feature modules are included
here and nowhere else, so the surface can be read in a single file.

Phase 2 added ``auth`` and ``users/me``; Phase 3 added the ``profile`` domain
(aggregate, completeness, privacy, preferences, six sections), the skill
catalogue and onboarding state. Phase 4 added ``connections``, the first domain
whose records belong to two accounts rather than one. Phase 5 adds the messaging
tables, which depend on connections. Phase 6 added ``notifications``, whose first
producers are connections and messages. Phase 7 adds ``media``, which every
later domain references by id. There are no stub routers for later phases: an
empty module that answers 404 looks like a deliberate 404 and is
indistinguishable from a forgotten one.

Phase 8 added ``stories`` after ``posts``. It is included **after** media because
stories reference `media_assets`, and order here is declaration order only — the
routes do not shadow each other — so this reads as dependency order for the same
reason the import list above does.

The realtime transport is mounted last and from a different module
(``app/api/v1/ws.py``) because it is the only router that is not a collection of
REST endpoints: it declares a single WebSocket route, and it sits under the same
``/api/v1`` prefix so the mobile client derives its socket URL from the one base
address it already has.
"""

from __future__ import annotations

from fastapi import APIRouter

from app.api.v1.endpoints import (
    admin_lectures,
    award,
    auth,
    calls,
    companies,
    connections,
    courses,
    cover_image,
    health,
    institutions,
    language,
    lectures,
    lecture_engagement,
    lecture_media,
    media,
    messaging,
    notifications,
    onboarding,
    opportunities,
    posts,
    profile,
    skills,
    stories,
    uploads,
    users,
    saved,
    application,
)
from app.api.v1.ws import router as ws_router

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(saved.router)
api_router.include_router(ws_router)
api_router.include_router(uploads.router)
api_router.include_router(lecture_media.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(application.router)
api_router.include_router(profile.router)
api_router.include_router(cover_image.router)
api_router.include_router(award.router)
api_router.include_router(language.router)
api_router.include_router(connections.router)
api_router.include_router(messaging.router)
api_router.include_router(notifications.router)
api_router.include_router(media.router)
api_router.include_router(posts.router)
api_router.include_router(stories.router)
api_router.include_router(skills.router)
api_router.include_router(onboarding.router)

# Phase 9's career domain. ``companies`` is included before ``opportunities``
# because every opportunity row points at a company; order is declaration order
# only, as everywhere else in this file. ``institutions`` joins them here — §1906
# assigns it to Phase 9 alongside companies, and it is independent of both.
api_router.include_router(companies.router)
api_router.include_router(opportunities.router)
api_router.include_router(institutions.router)

# Phase 14 — calling. Included **after** messaging because every call is bound to
# a conversation and inherits its membership, so the endpoints it depends on are
# declared first. Order is declaration order only, as everywhere else in this
# file: the paths do not shadow each other, so this reads as dependency order.
api_router.include_router(calls.router)

# Stage 2 of the Learning Hub — the catalogue reads. Included **after** media
# because courses reference ``media_assets`` (thumbnail and lecture media
# pointers), so the table's router is declared first; order is declaration
# order only, as everywhere else in this file.
api_router.include_router(lectures.router)
api_router.include_router(admin_lectures.router)
api_router.include_router(lecture_engagement.router)
