import os

BASE = r'C:\mahaa\services\learn-service'

def write_file(rel_path, content):
    full = os.path.join(BASE, rel_path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, 'w', encoding='utf-8') as f:
        f.write(content)
    print(f"  Wrote: {rel_path}")

print("Creating learn-docker-service modules...")

# 1. Core errors
write_file('app/core/errors.py', '''"""Error contract for the Learn service."""
from __future__ import annotations
from typing import Any
from fastapi import status

class ErrorCode:
    BAD_REQUEST = "bad_request"
    VALIDATION_ERROR = "validation_error"
    NOT_AUTHENTICATED = "not_authenticated"
    FORBIDDEN = "forbidden"
    NOT_FOUND = "not_found"
    CONFLICT = "conflict"
    UNPROCESSABLE = "unprocessable"
    SERVICE_UNAVAILABLE = "service_unavailable"
    INTERNAL_ERROR = "internal_error"

DEFAULT_MESSAGES = {
    status.HTTP_400_BAD_REQUEST: "The request could not be understood.",
    status.HTTP_401_UNAUTHORIZED: "Please sign in to continue.",
    status.HTTP_403_FORBIDDEN: "You do not have access to this.",
    status.HTTP_404_NOT_FOUND: "The requested resource was not found.",
    status.HTTP_409_CONFLICT: "That conflicts with something that already exists.",
    status.HTTP_422_UNPROCESSABLE_CONTENT: "Some of the details provided were not valid.",
    status.HTTP_429_TOO_MANY_REQUESTS: "Too many attempts. Please try again shortly.",
    status.HTTP_503_SERVICE_UNAVAILABLE: "The service is temporarily unavailable.",
}

def error_detail(field, message, type_=None):
    return {"field": field, "message": message, "type": type_}

def error_payload(*, code, message, details=None, request_id=None):
    return {"error": {"code": code, "message": message, "details": details, "request_id": request_id}}

def message_for(status_code, override=None):
    return override or DEFAULT_MESSAGES.get(status_code, "The request could not be completed.")

class TokenError(Exception):
    pass

class ApiError(Exception):
    def __init__(self, status_code, code, message=None, details=None):
        self.status_code = status_code
        self.code = code
        self.message = message or message_for(status_code)
        self.details = details
        super().__init__(self.message)
''')

print("Progress: core/errors.py created")
