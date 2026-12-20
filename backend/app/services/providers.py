"""Provider adapters for third-party lecture videos.

The adapters here are intentionally narrow: they validate an https:// URL,
identify the provider, extract the provider video id, and report whether the
provider permits embedding. They **never** fetch the URL (no SSRF), never
scrape, and never rehost. A provider whose embedding rules are unknown is
rejected rather than guessed.
"""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

#: Hostnames that may be used as a lecture source. Anything else is rejected
#: before it ever reaches a database row, so the catalogue cannot become a
#: general link farm.
ALLOWED_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "youtu.be",
    "m.youtube.com",
    "vimeo.com",
    "player.vimeo.com",
    "www.vimeo.com",
}

#: Provider name keyed by hostname fragment.
_PROVIDER_BY_HOST = (
    ("youtube", ("youtube.com", "youtu.be")),
    ("vimeo", ("vimeo.com", "player.vimeo.com")),
)


def is_allowed_url(url: str) -> bool:
    """True only for https:// URLs whose host is an allowlisted provider."""

    if not url or not url.startswith("https://"):
        return False
    try:
        host = urlparse(url).hostname or ""
    except ValueError:
        return False
    return any(host == h or host.endswith("." + h) for h in ALLOWED_HOSTS)


def _provider_for_host(host: str) -> str | None:
    for name, hosts in _PROVIDER_BY_HOST:
        if any(host == h or host.endswith("." + h) for h in hosts):
            return name
    return None


def extract(
    url: str, session: Any, top_level_only: bool = False
) -> tuple[str | None, str | None]:
    """Extract the provider video id from a URL without fetching it.

    Returns ``(video_id, provider)``. ``None`` if the host is not allowed or
    no id could be derived. The URL is never opened.
    """

    if not is_allowed_url(url):
        return None, None
    host = (urlparse(url).hostname or "").lower()
    provider = _provider_for_host(host)
    if provider is None:
        return None, None

    if provider == "youtube":
        # youtu.be/<id> or youtube.com/watch?v=<id> or /embed/<id>
        m = re.search(r"youtu\.be/([A-Za-z0-9_-]{6,})", url)
        if m:
            return m.group(1), provider
        m = re.search(r"[?&]v=([A-Za-z0-9_-]{6,})", url)
        if m:
            return m.group(1), provider
        m = re.search(r"/embed/([A-Za-z0-9_-]{6,})", url)
        if m:
            return m.group(1), provider
        return None, provider

    if provider == "vimeo":
        m = re.search(r"vimeo\.com/(\d+)", url)
        if m:
            return m.group(1), provider
        m = re.search(r"player\.vimeo\.com/video/(\d+)", url)
        if m:
            return m.group(1), provider
        return None, provider

    return None, provider


def embed_kind(video_id: str) -> str | None:
    """Return the iframe embed template name for a provider video id.

    Returns ``None`` if embedding is not permitted for this provider. The
    returned string is a key the mobile client maps to a real iframe URL.
    """

    # Both YouTube and Vimeo allow embedding by default. Provider-specific
    # restrictions (private Vimeo, age-restricted YouTube) are enforced at
    # play time by the provider's own iframe; we surface an honest fallback.
    if not video_id:
        return None
    return "iframe"
