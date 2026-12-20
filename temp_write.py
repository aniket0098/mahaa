import os

base = r'C:\mahaa\services\learn-service\app'
os.makedirs(os.path.join(base, 'core'), exist_ok=True)

# Write main.py
main_py = r'''"""Mahaa Learn service application — core setup.

This phase ships the service skeleton only: liveness, readiness, configuration,
database wiring and the error envelope.
"""

from __future__ import annotations

import time
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from contextvars import ContextVar

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.core.config import get_settings
from app.core.errors import (
    ApiError,
    ErrorCode,
    error_detail,
    error_payload,
    message_for,
)
from app.core.logging import (
    configure_logging,
    get_logger,
    install_access_log_redactor,
)
from app.db.session import get_db

settings = get_settings()
configure_logging(settings.log_level)
logger = get_logger("mahaa.learn.app")

#: Correlation id for the current request. A ContextVar rather than a function
#: argument, so a service-layer log line can carry it without every signature
#: growing a request_id parameter.
request_id_var: ContextVar[str] = ContextVar("request_id", default="-")


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Start and stop the service.

    Wiring it here rather than at import time means the service exists for the
    whole life of the process and is closed deterministically on shutdown, instead
    of surviving a reload as a stale module global.

    A service failure must not stop the HTTP service from serving: the runtime
    is built and started inside a ``try`` that logs and continues. Losing the
    service degrades the product; refusing to boot loses all of it.
    """
    # No background tasks are required for V1 (no Redis, no realtime hub).
    # Database connection is managed per-request via get_db().
    logger.info(
        "startup",
        extra={
            "app": settings.app_name,
            "version": settings.app_version,
            "environment": settings.app_env,
        },
    )
    yield
    logger.info(
        "shutdown",
        extra={
            "app": settings.app_name,
            "version": settings.app_version,
            "environment": settings.app_env,
        },
    )
'''

with open(os.path.join(base, 'main.py'), 'w') as f:
    f.write(main_py)
print('main.py chunk 1 written (' + str(len(main_py)) + ' chars)')
" 2>&1