"""Phase 38C/38D — advanced messaging interactions: reactions, replies, forwards,
pins and search.

The same A/B/C triangle Phase 5 established: **A and B are connected; C is not in
the thread.** Every rule below is written so that C must be refused, because a
suite with one account cannot tell a working membership check from a missing one.

Two groups of tests:

* **Pure** tests (no database) exercise the pieces that are plain data: the new
  realtime event vocabulary, the fixed reaction set, the request-schema contracts,
  and the LIKE-pattern escaper. These run everywhere.
* **Database** tests drive the real HTTP routes through the rolled-back session
  fixture. They skip unless a local PostgreSQL is configured, exactly like the
  Phase 5 suite — the rules they assert (uniqueness, membership, LIKE semantics)
  are properties of the database, and a stand-in would test none of them.
"""

from __future__ import annotations

import uuid

import pytest
from pydantic import ValidationError

from app.realtime.events import BROADCAST_EVENT_TYPES, KNOWN_EVENT_TYPES, EventType
from app.schemas.messaging import (
    ALLOWED_REACTIONS,
    MessageCreate,
    ReactionCreate,
)
from app.services.messaging import _like_pattern
from tests.conftest import register

NOBODY = str(uuid.UUID(int=0))

# --- Phase 38D route inventory -----------------------------------------------
#
# Every new route, with a body where the method needs one. Used by the
# authentication test: none may answer before it has a token.

NEW_ROUTES = [
    ("post", f"/api/v1/messages/{NOBODY}/reactions", {"emoji": "👍"}),
    ("delete", f"/api/v1/messages/{NOBODY}/reactions/%F0%9F%91%8D", None),
    ("get", f"/api/v1/conversations/{NOBODY}/pins", None),
    ("post", f"/api/v1/conversations/{NOBODY}/pins", {"message_id": NOBODY}),
    ("delete", f"/api/v1/conversations/{NOBODY}/pins/{NOBODY}", None),
    ("post", f"/api/v1/messages/{NOBODY}/forward", {"conversation_id": NOBODY}),
    ("get", f"/api/v1/conversations/{NOBODY}/search?q=hello", None),
]

NEW_ROUTE_IDS = [f"{method.upper()} {path}" for method, path, _ in NEW_ROUTES]


def _call(api_client, method: str, path: str, body=None, headers=None):
    kwargs = {} if headers is None else {"headers": headers}
    if body is not None:
        kwargs["json"] = body
    return getattr(api_client, method)(path, **kwargs)


# --- pure: the event vocabulary ----------------------------------------------


def test_the_new_events_are_known() -> None:
    for name in (
        "MESSAGE_DELETED",
        "MESSAGE_REACTION_ADDED",
        "MESSAGE_REACTION_REMOVED",
        "MESSAGE_PINNED",
        "MESSAGE_UNPINNED",
        "MESSAGE_FORWARDED",
    ):
        assert getattr(EventType, name) in KNOWN_EVENT_TYPES


def test_the_new_events_are_targeted_not_broadcast() -> None:
    """A message event names its recipient. It must never be a fan-out.

    A broadcast ``message.*`` event would deliver private thread content to every
    connected member. The event vocabulary is where that decision lives, so it is
    asserted here rather than left to the hub.
    """

    for name in (
        "MESSAGE_CREATED",
        "MESSAGE_UPDATED",
        "MESSAGE_DELETED",
        "MESSAGE_REACTION_ADDED",
        "MESSAGE_REACTION_REMOVED",
        "MESSAGE_PINNED",
        "MESSAGE_UNPINNED",
        "MESSAGE_FORWARDED",
    ):
        assert getattr(EventType, name) not in BROADCAST_EVENT_TYPES


# --- pure: the fixed reaction set --------------------------------------------


def test_the_reaction_set_is_fixed_and_small() -> None:
    assert ALLOWED_REACTIONS == ("👍", "❤️", "😂", "😮", "😢", "🙌")
    assert len(set(ALLOWED_REACTIONS)) == len(ALLOWED_REACTIONS)


@pytest.mark.parametrize("emoji", ALLOWED_REACTIONS)
def test_a_supported_emoji_is_accepted(emoji: str) -> None:
    assert ReactionCreate(emoji=emoji).emoji == emoji


@pytest.mark.parametrize("emoji", ["🔥", "text", "", "🙌🙌"])
def test_an_unsupported_emoji_is_refused(emoji: str) -> None:
    with pytest.raises(ValidationError):
        ReactionCreate(emoji=emoji)


def test_a_reaction_body_cannot_carry_a_user() -> None:
    """``extra="forbid"`` — a client cannot name who reacted."""

    with pytest.raises(ValidationError):
        ReactionCreate(emoji="👍", user_id=NOBODY)  # type: ignore[call-arg]


# --- pure: the request schema ------------------------------------------------


def test_a_reply_pointer_is_accepted_on_create() -> None:
    created = MessageCreate(body="hi", reply_to_message_id=uuid.uuid4())
    assert created.reply_to_message_id is not None


def test_create_has_no_forward_field_and_forbids_one() -> None:
    """Forwarding goes through its own endpoint; a create cannot forge a forward."""

    with pytest.raises(ValidationError):
        MessageCreate(body="hi", forwarded_from_message_id=uuid.uuid4())  # type: ignore[call-arg]


# --- pure: the search pattern escaper ----------------------------------------


def test_like_metacharacters_are_escaped() -> None:
    # Without escaping, `%` matches everything and `_` matches any character.
    assert _like_pattern("100%") == "%100\\%%"
    assert _like_pattern("a_b") == "%a\\_b%"
    assert _like_pattern("back\\slash") == "%back\\\\slash%"


def test_a_plain_query_wraps_in_wildcards() -> None:
    assert _like_pattern("offer") == "%offer%"


# --- database: helpers and fixtures ------------------------------------------


def _connect(api_client, a, b) -> str:
    """Give A and B an accepted connection, through the real Phase 4 routes."""

    sent = api_client.post(
        "/api/v1/connections", json={"user_id": b.id}, headers=a.headers
    )
    assert sent.status_code == 201, sent.text
    accepted = api_client.post(
        f"/api/v1/connections/{sent.json()['id']}/accept", headers=b.headers
    )
    assert accepted.status_code == 200, accepted.text
    return sent.json()["id"]


def _thread(api_client, a, b) -> dict:
    _connect(api_client, a, b)
    created = api_client.post(
        "/api/v1/conversations", json={"user_id": b.id}, headers=a.headers
    )
    assert created.status_code == 201, created.text
    return created.json()


def _send(api_client, account, conversation_id: str, body: str, **extra) -> dict:
    response = api_client.post(
        f"/api/v1/conversations/{conversation_id}/messages",
        json={"body": body, **extra},
        headers=account.headers,
    )
    assert response.status_code == 201, response.text
    return response.json()


@pytest.fixture()
def thread(api_client, candidate, other_candidate):
    """A and B, connected, with one conversation and one message from A."""

    conversation = _thread(api_client, candidate, other_candidate)
    message = _send(api_client, candidate, conversation["id"], "Hello B")
    return {"conversation": conversation, "message": message}


@pytest.fixture()
def stranger(api_client):
    """User C. Never a member of A and B's thread."""

    return register(api_client, f"stranger.{uuid.uuid4().hex[:12]}@example.com")


# --- database: authentication ------------------------------------------------


@pytest.mark.parametrize("method,path,body", NEW_ROUTES, ids=NEW_ROUTE_IDS)
def test_every_new_route_needs_a_token(api_client, method, path, body) -> None:
    response = _call(api_client, method, path, body)

    assert response.status_code == 401, response.text
    assert response.json()["error"]["code"] == "not_authenticated"


# --- database: reactions -----------------------------------------------------


def test_a_member_can_react_and_the_count_reflects_it(
    api_client, thread, other_candidate
) -> None:
    message_id = thread["message"]["id"]

    response = api_client.post(
        f"/api/v1/messages/{message_id}/reactions",
        json={"emoji": "👍"},
        headers=other_candidate.headers,
    )
    assert response.status_code == 200, response.text
    chips = response.json()["reactions"]
    assert any(c["emoji"] == "👍" and c["count"] == 1 for c in chips)
    # B is the reactor, so `reacted` is true in B's own read.
    assert any(c["emoji"] == "👍" and c["reacted"] for c in chips)


def test_reacting_twice_is_idempotent(api_client, thread, other_candidate) -> None:
    message_id = thread["message"]["id"]
    url = f"/api/v1/messages/{message_id}/reactions"

    first = api_client.post(url, json={"emoji": "❤️"}, headers=other_candidate.headers)
    second = api_client.post(url, json={"emoji": "❤️"}, headers=other_candidate.headers)

    assert first.status_code == 200 and second.status_code == 200
    chips = [c for c in second.json()["reactions"] if c["emoji"] == "❤️"]
    assert len(chips) == 1 and chips[0]["count"] == 1


def test_a_member_can_remove_their_own_reaction(
    api_client, thread, other_candidate
) -> None:
    message_id = thread["message"]["id"]
    api_client.post(
        f"/api/v1/messages/{message_id}/reactions",
        json={"emoji": "😂"},
        headers=other_candidate.headers,
    )

    removed = api_client.delete(
        f"/api/v1/messages/{message_id}/reactions/%F0%9F%98%82",
        headers=other_candidate.headers,
    )

    assert removed.status_code == 200, removed.text
    assert [c for c in removed.json()["reactions"] if c["emoji"] == "😂"] == []


def test_an_unsupported_emoji_is_422(api_client, thread, candidate) -> None:
    response = api_client.post(
        f"/api/v1/messages/{thread['message']['id']}/reactions",
        json={"emoji": "🔥"},
        headers=candidate.headers,
    )
    assert response.status_code == 422, response.text


def test_a_stranger_cannot_react(api_client, thread, stranger) -> None:
    response = api_client.post(
        f"/api/v1/messages/{thread['message']['id']}/reactions",
        json={"emoji": "👍"},
        headers=stranger.headers,
    )
    assert response.status_code == 404, response.text



# --- database: replies -------------------------------------------------------


def test_a_reply_points_at_a_message_in_the_same_conversation(
    api_client, thread, other_candidate
) -> None:
    original = thread["message"]["id"]
    reply = api_client.post(
        f"/api/v1/conversations/{thread['conversation']['id']}/messages",
        json={"body": "Replying", "reply_to_message_id": original},
        headers=other_candidate.headers,
    )
    assert reply.status_code == 201, reply.text
    body = reply.json()
    assert body["reply_to"] is not None
    assert body["reply_to"]["message_id"] == original
    assert body["reply_to"]["deleted"] is False
    assert body["reply_to"]["body"] == "Hello B"


def test_a_reply_pointer_must_name_a_real_message(
    api_client, thread, other_candidate
) -> None:
    """An unknown id is a 404 — the pointer is validated against the stored rows."""

    response = api_client.post(
        f"/api/v1/conversations/{thread['conversation']['id']}/messages",
        json={"body": "quote", "reply_to_message_id": str(uuid.uuid4())},
        headers=other_candidate.headers,
    )
    assert response.status_code == 404, response.text


def test_a_reply_to_a_tombstone_is_refused(
    api_client, thread, candidate, other_candidate
) -> None:
    original = thread["message"]["id"]
    assert (
        api_client.delete(
            f"/api/v1/messages/{original}", headers=candidate.headers
        ).status_code
        == 204
    )

    response = api_client.post(
        f"/api/v1/conversations/{thread['conversation']['id']}/messages",
        json={"body": "quote", "reply_to_message_id": original},
        headers=other_candidate.headers,
    )
    assert response.status_code == 404, response.text


# --- database: pins ----------------------------------------------------------


def test_a_member_pins_lists_and_unpins(api_client, thread, candidate) -> None:
    conversation_id = thread["conversation"]["id"]
    message_id = thread["message"]["id"]

    pinned = api_client.post(
        f"/api/v1/conversations/{conversation_id}/pins",
        json={"message_id": message_id},
        headers=candidate.headers,
    )
    assert pinned.status_code == 204, pinned.text

    listed = api_client.get(
        f"/api/v1/conversations/{conversation_id}/pins", headers=candidate.headers
    )
    assert listed.status_code == 200, listed.text
    assert [p["message"]["id"] for p in listed.json()] == [message_id]

    unpinned = api_client.delete(
        f"/api/v1/conversations/{conversation_id}/pins/{message_id}",
        headers=candidate.headers,
    )
    assert unpinned.status_code == 204, unpinned.text
    assert (
        api_client.get(
            f"/api/v1/conversations/{conversation_id}/pins", headers=candidate.headers
        ).json()
        == []
    )


def test_pinning_twice_is_one_pin(api_client, thread, candidate) -> None:
    conversation_id = thread["conversation"]["id"]
    url = f"/api/v1/conversations/{conversation_id}/pins"
    payload = {"message_id": thread["message"]["id"]}

    assert api_client.post(url, json=payload, headers=candidate.headers).status_code == 204
    assert api_client.post(url, json=payload, headers=candidate.headers).status_code == 204

    assert len(api_client.get(url, headers=candidate.headers).json()) == 1


def test_a_stranger_cannot_pin(api_client, thread, stranger) -> None:
    response = api_client.post(
        f"/api/v1/conversations/{thread['conversation']['id']}/pins",
        json={"message_id": thread["message"]["id"]},
        headers=stranger.headers,
    )
    assert response.status_code == 404, response.text



# --- database: forwarding ----------------------------------------------------


def test_a_member_can_forward_into_a_thread_they_are_in(
    api_client, thread, other_candidate
) -> None:
    forwarded = api_client.post(
        f"/api/v1/messages/{thread['message']['id']}/forward",
        json={"conversation_id": thread["conversation"]["id"]},
        headers=other_candidate.headers,
    )
    assert forwarded.status_code == 201, forwarded.text
    body = forwarded.json()
    assert body["forwarded"] is True
    assert body["body"] == "Hello B"
    # The forwarder is the sender of the copy, not the original author.
    assert body["sender"]["user_id"] == other_candidate.id


def test_a_stranger_cannot_forward(api_client, thread, stranger) -> None:
    response = api_client.post(
        f"/api/v1/messages/{thread['message']['id']}/forward",
        json={"conversation_id": thread["conversation"]["id"]},
        headers=stranger.headers,
    )
    assert response.status_code == 404, response.text


# --- database: search --------------------------------------------------------


def test_search_is_empty_for_a_blank_query(api_client, thread, candidate) -> None:
    response = api_client.get(
        f"/api/v1/conversations/{thread['conversation']['id']}/search?q=",
        headers=candidate.headers,
    )
    assert response.status_code == 200, response.text
    assert response.json() == {"items": [], "next_cursor": None, "has_more": False}


def test_search_finds_a_substring_case_insensitively(
    api_client, thread, candidate
) -> None:
    response = api_client.get(
        f"/api/v1/conversations/{thread['conversation']['id']}/search?q=hello",
        headers=candidate.headers,
    )
    assert response.status_code == 200, response.text
    assert [m["id"] for m in response.json()["items"]] == [thread["message"]["id"]]


def test_search_excludes_a_tombstone(api_client, thread, candidate) -> None:
    message_id = thread["message"]["id"]
    assert (
        api_client.delete(
            f"/api/v1/messages/{message_id}", headers=candidate.headers
        ).status_code
        == 204
    )

    response = api_client.get(
        f"/api/v1/conversations/{thread['conversation']['id']}/search?q=hello",
        headers=candidate.headers,
    )
    assert response.json()["items"] == []


def test_a_stranger_cannot_search(api_client, thread, stranger) -> None:
    response = api_client.get(
        f"/api/v1/conversations/{thread['conversation']['id']}/search?q=hello",
        headers=stranger.headers,
    )
    assert response.status_code == 404, response.text

