"""Presence — who is online right now, and when somebody was last seen (38G).

**Presence is a fact about liveness, not a stored profile field.** The in-process
hub already knows which sockets are attached to *this* instance; a member is
online when they hold a live socket *or* their last heartbeat is inside a short
TTL. The TTL is the important part: a mobile client that is backgrounded or loses
signal never sends a clean ``close``, so "connected" cannot be inferred from the
absence of a disconnect. Only a heartbeat that stops arriving proves the peer is
gone — the same rule ``api/v1/ws.py`` already applies to close a half-open socket.

**Two facts, two lifetimes.** ``is_online`` is derived live from the hub. The
``last_seen`` instant is *stored* — it is the answer to "when were they last
here?", which has to survive the moment they leave — and this store holds it for
the process lifetime.

**Honest about the deployment shape.** This store is process-local, exactly like
the hub and the ``LocalEventBus``: on a multi-instance deployment a heartbeat
landing on instance A is invisible to instance B. The server never *claims* more
than it knows — a member is reported offline when this instance cannot see them,
never fabricated online — and ``PresenceStore.cross_instance`` reports which mode
is in force. A durable, cross-instance last-seen belongs with a Redis-backed bus
on a later stage; this one is real, just local.
"""

from __future__ import annotations

import time
import uuid

from app.core.logging import get_logger
from app.realtime.runtime import get_runtime

logger = get_logger("mahaa.presence")

#: How long a heartbeat keeps a member "online" without a fresh one. Chosen a
#: little longer than the socket heartbeat interval so one missed frame does not
#: flap a member offline, and short enough that a vanished client clears promptly.
DEFAULT_TTL_SECONDS = 60.0


class PresenceStore:
    """A process-local registry of heartbeats and last-seen instants.

    Not thread-safe by design — every mutation runs on the event loop, the same
    constraint the hub documents. Tests build their own instance.
    """

    def __init__(self, ttl_seconds: float = DEFAULT_TTL_SECONDS) -> None:
        self._ttl = ttl_seconds
        self._heartbeats: dict[str, float] = {}
        self._last_seen: dict[str, float] = {}

    @property
    def cross_instance(self) -> bool:
        """Always ``False``: this store sees only the current process."""
        return False

    @property
    def ttl_seconds(self) -> float:
        return self._ttl

    def mark_present(self, user_id: str, *, now: float | None = None) -> None:
        """Record a heartbeat from ``user_id``.

        Called on socket open and on every answered heartbeat, so the entry is
        only ever as stale as the most recent round trip.
        """
        stamp = time.monotonic() if now is None else now
        self._heartbeats[user_id] = stamp

    def mark_gone(self, user_id: str, *, now: float | None = None) -> None:
        """Move ``user_id`` to offline, stamping their last-seen instant.

        The last-seen stamp is the *real* wall-clock time the process observed
        them leave — not the monotonic heartbeat clock — because it is rendered to
        a person.
        """
        self._heartbeats.pop(user_id, None)
        self._last_seen[user_id] = time.time() if now is None else now

    def is_online(self, user_id: str, *, now: float | None = None) -> bool:
        """True when a heartbeat is inside the TTL.

        A member who never checked in is offline, and a member whose heartbeat has
        expired is offline even though no disconnect ever fired — which is the
        whole reason the TTL exists.
        """
        stamp = self._heartbeats.get(user_id)
        if stamp is None:
            return False
        current = time.monotonic() if now is None else now
        if current - stamp > self._ttl:
            # Expired: drop it lazily rather than waiting for a sweep, so the next
            # read is correct even if prune() never ran.
            self._heartbeats.pop(user_id, None)
            return False
        return True

    def last_seen(self, user_id: str) -> float | None:
        """The wall-clock instant the process last saw ``user_id``, or ``None``."""
        return self._last_seen.get(user_id)

    def prune(self, *, now: float | None = None) -> int:
        """Forget every heartbeat past its TTL. Returns how many were dropped."""
        current = time.monotonic() if now is None else now
        stale = [
            user_id
            for user_id, stamp in self._heartbeats.items()
            if current - stamp > self._ttl
        ]
        for user_id in stale:
            self._heartbeats.pop(user_id, None)
        return len(stale)

    def online_ids(self, *, now: float | None = None) -> frozenset[str]:
        """Every member whose heartbeat is currently fresh."""
        return frozenset(
            user_id
            for user_id in list(self._heartbeats)
            if self.is_online(user_id, now=now)
        )

    def reset(self) -> None:
        """Clear all state. Test helper."""
        self._heartbeats.clear()
        self._last_seen.clear()


#: The process-wide store. Lazily built so importing this module has no cost.
_store: PresenceStore | None = None


def get_presence_store() -> PresenceStore:
    global _store
    if _store is None:
        _store = PresenceStore()
    return _store


def set_presence_store(store: PresenceStore | None) -> None:
    """Install or clear the process store. Test seam."""
    global _store
    _store = store


def _key(user_id: uuid.UUID | str) -> str:
    return str(user_id)


def is_online(user_id: uuid.UUID | str) -> bool:
    """Whether ``user_id`` is online **to this process**.

    Consults the heartbeat store first, then the in-process hub: a live socket is
    definitive even in the instant before its first heartbeat is recorded.
    """
    key = _key(user_id)
    if get_presence_store().is_online(key):
        return True
    runtime = get_runtime()
    return runtime is not None and key in runtime.hub.connected_user_ids


def last_seen_at(user_id: uuid.UUID | str) -> str | None:
    """The last-seen instant as an ISO string, or ``None`` if never seen."""
    from datetime import UTC, datetime

    stamp = get_presence_store().last_seen(_key(user_id))
    if stamp is None:
        return None
    return datetime.fromtimestamp(stamp, tz=UTC).isoformat()


__all__ = [
    "DEFAULT_TTL_SECONDS",
    "PresenceStore",
    "get_presence_store",
    "is_online",
    "last_seen_at",
    "set_presence_store",
]

