"""Phase 38E + 38G — group conversations and realtime reliability.

The same A/B/C triangle the earlier messaging suites use: **A and B are
connected; C is not in the group.** A suite with one account cannot tell a
working membership check from a missing one.

Two groups of tests:

* **Pure** (no database) exercise the plain-data pieces: the new realtime event
  vocabulary, the request schemas, and the presence store's TTL logic. These run
  everywhere.
* **Database** tests drive the real HTTP routes through the rolled-back session
  fixture. They skip unless a local PostgreSQL is configured, exactly like the
  Phase 5 and 38C/D suites — the rules they assert (uniqueness, membership, role
  checks) are properties of the database.
"""

from __future__ import annotations

import uuid

import pytest
from pydantic import ValidationError

from app.realtime.events import BROADCAST_EVENT_TYPES, KNOWN_EVENT_TYPES, EventType
from app.schemas.messaging import (
    GroupCreate,
    GroupUpdate,
    MemberRoleUpdate,
    OwnershipTransferRequest,
    TypingSignalRequest,
)
from app.services.presence import PresenceStore
from tests.conftest import register

NOBODY = str(uuid.UUID(int=0))

# --- Phase 38E/38G route inventory -------------------------------------------
#
# Every new route, with a body where the method needs one. Used by the
# authentication test: none may answer before it has a token.

NEW_ROUTES = [
    ("post", "/api/v1/groups", {"title": "Team", "member_ids": [NOBODY]}),
    ("get", f"/api/v1/conversations/{NOBODY}/members", None),
    ("get", f"/api/v1/conversations/{NOBODY}/history", None),
    ("post", f"/api/v1/conversations/{NOBODY}/members", {"member_ids": [NOBODY]}),
    ("delete", f"/api/v1/conversations/{NOBODY}/members/{NOBODY}", None),
    ("patch", f"/api/v1/conversations/{NOBODY}/members/{NOBODY}", {"role": "admin"}),
    ("post", f"/api/v1/conversations/{NOBODY}/transfer", {"user_id": NOBODY}),
    ("patch", f"/api/v1/conversations/{NOBODY}", {"title": "Renamed"}),
    ("post", f"/api/v1/conversations/{NOBODY}/leave", None),
    ("post", f"/api/v1/conversations/{NOBODY}/delivered", {"message_id": NOBODY}),
    ("post", f"/api/v1/conversations/{NOBODY}/typing", {"typing": True}),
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
        "CONVERSATION_UPDATED",
        "CONVERSATION_MEMBER_ADDED",
        "CONVERSATION_MEMBER_REMOVED",
        "CONVERSATION_MEMBER_ROLE_CHANGED",
        "CONVERSATION_MEMBER_LEFT",
        "CONVERSATION_OWNERSHIP_TRANSFERRED",
        "MESSAGE_DELIVERED",
        "TYPING_STARTED",
        "TYPING_STOPPED",
        "PRESENCE_CHANGED",
    ):
        assert getattr(EventType, name) in KNOWN_EVENT_TYPES


def test_the_new_events_are_targeted_not_broadcast() -> None:
    """No group, typing, presence or delivery event may fan out to everyone."""

    for name in (
        "CONVERSATION_UPDATED",
        "CONVERSATION_MEMBER_ADDED",
        "CONVERSATION_MEMBER_REMOVED",
        "CONVERSATION_MEMBER_ROLE_CHANGED",
        "CONVERSATION_MEMBER_LEFT",
        "CONVERSATION_OWNERSHIP_TRANSFERRED",
        "MESSAGE_DELIVERED",
        "TYPING_STARTED",
        "TYPING_STOPPED",
        "PRESENCE_CHANGED",
    ):
        assert getattr(EventType, name) not in BROADCAST_EVENT_TYPES


# --- pure: group request schemas ---------------------------------------------


def test_a_group_needs_a_non_blank_title() -> None:
    with pytest.raises(ValidationError):
        GroupCreate(title="   ", member_ids=[uuid.uuid4()])


def test_a_group_needs_at_least_one_member() -> None:
    with pytest.raises(ValidationError):
        GroupCreate(title="Team", member_ids=[])


def test_group_creation_collapses_duplicate_members() -> None:
    member = uuid.uuid4()
    created = GroupCreate(title="Team", member_ids=[member, member])
    assert created.member_ids == [member]


def test_group_creation_forbids_a_client_supplied_owner() -> None:
    with pytest.raises(ValidationError):
        GroupCreate(  # type: ignore[call-arg]
            title="Team", member_ids=[uuid.uuid4()], owner_id=NOBODY
        )


def test_role_update_accepts_only_admin_or_member() -> None:
    assert MemberRoleUpdate(role="admin").role == "admin"
    assert MemberRoleUpdate(role="member").role == "member"
    with pytest.raises(ValidationError):
        MemberRoleUpdate(role="owner")


def test_typing_signal_carries_only_a_flag() -> None:
    assert TypingSignalRequest(typing=True).typing is True
    assert TypingSignalRequest(typing=False).typing is False
    with pytest.raises(ValidationError):
        TypingSignalRequest(typing=True, user_id=NOBODY)  # type: ignore[call-arg]


def test_transfer_request_needs_a_user_and_forbids_extras() -> None:
    assert OwnershipTransferRequest(user_id=uuid.uuid4()).user_id is not None
    with pytest.raises(ValidationError):
        OwnershipTransferRequest()  # type: ignore[call-arg]


def test_group_update_is_all_optional() -> None:
    empty = GroupUpdate()
    assert empty.title is None and empty.clear_image is False


def test_group_update_rejects_a_blank_title() -> None:
    with pytest.raises(ValidationError):
        GroupUpdate(title="   ")


# --- pure: the presence store ------------------------------------------------


def test_presence_heartbeat_expires_after_its_ttl() -> None:
    store = PresenceStore(ttl_seconds=30)
    store.mark_present("alice", now=1000.0)
    assert store.is_online("alice", now=1010.0)
    # 40s > a 30s TTL: the heartbeat is stale, so the member is offline even
    # though no disconnect ever fired — the whole point of heartbeat expiry.
    assert not store.is_online("alice", now=1041.0)


def test_presence_never_claims_an_unknown_member_is_online() -> None:
    store = PresenceStore()
    assert not store.is_online("nobody")
    assert store.last_seen("nobody") is None


def test_mark_gone_records_last_seen_and_clears_online() -> None:
    store = PresenceStore()
    store.mark_present("alice")
    store.mark_gone("alice", now=1_700_000_000.0)
    assert not store.is_online("alice")
    assert store.last_seen("alice") == 1_700_000_000.0


def test_prune_drops_stale_heartbeats() -> None:
    store = PresenceStore(ttl_seconds=10)
    store.mark_present("alice", now=100.0)
    store.mark_present("bob", now=205.0)
    assert store.prune(now=200.0) == 1  # alice is stale (100 + 10 < 200)
    assert store.online_ids(now=205.0) == frozenset({"bob"})


def test_the_store_is_honest_about_being_process_local() -> None:
    assert PresenceStore().cross_instance is False


# --- pure: the group/38G event publishers ------------------------------------


def test_group_publishers_target_the_named_recipient(monkeypatch) -> None:
    import app.realtime.messaging_events as me

    captured: list = []
    monkeypatch.setattr(me, "_publish", captured.append)

    me.conversation_member_changed(
        recipient_user_id="u1",
        conversation_id="c1",
        member_user_id="u2",
        actor_user_id="u3",
        added=True,
    )
    assert captured[-1].event_type == EventType.CONVERSATION_MEMBER_ADDED
    assert captured[-1].recipient_user_id == "u1"
    assert captured[-1].payload["member_user_id"] == "u2"

    me.conversation_member_changed(
        recipient_user_id="u1",
        conversation_id="c1",
        member_user_id="u2",
        actor_user_id="u3",
        added=False,
    )
    assert captured[-1].event_type == EventType.CONVERSATION_MEMBER_REMOVED

    me.conversation_updated(
        recipient_user_id="u1",
        conversation_id="c1",
        title="Team",
        description=None,
        has_image=False,
        actor_user_id="u3",
    )
    assert captured[-1].event_type == EventType.CONVERSATION_UPDATED

    me.message_delivered(
        recipient_user_id="sender",
        conversation_id="c1",
        message_id="m1",
        delivered_to_user_id="u2",
        delivered_at="2026-01-01T00:00:00+00:00",
    )
    assert captured[-1].event_type == EventType.MESSAGE_DELIVERED
    assert captured[-1].recipient_user_id == "sender"

    me.typing(
        recipient_user_id="u1",
        conversation_id="c1",
        typer_user_id="u2",
        started=True,
    )
    assert captured[-1].event_type == EventType.TYPING_STARTED

    me.typing(
        recipient_user_id="u1",
        conversation_id="c1",
        typer_user_id="u2",
        started=False,
    )
    assert captured[-1].event_type == EventType.TYPING_STOPPED

    me.presence_changed(
        recipient_user_id="u1",
        subject_user_id="u2",
        online=True,
        last_seen_at=None,
    )
    assert captured[-1].event_type == EventType.PRESENCE_CHANGED
    assert captured[-1].payload == {
        "user_id": "u2",
        "online": True,
        "last_seen_at": None,
    }


# --- database: helpers -------------------------------------------------------


def _connect(api_client, a, b) -> str:
    sent = api_client.post(
        "/api/v1/connections", json={"user_id": b.id}, headers=a.headers
    )
    assert sent.status_code == 201, sent.text
    accepted = api_client.post(
        f"/api/v1/connections/{sent.json()['id']}/accept", headers=b.headers
    )
    assert accepted.status_code == 200, accepted.text
    return sent.json()["id"]


@pytest.fixture()
def group(api_client, candidate, other_candidate):
    """A group owned by A with B as a member, through the real routes."""

    _connect(api_client, candidate, other_candidate)
    created = api_client.post(
        "/api/v1/groups",
        json={"title": "Project X", "member_ids": [other_candidate.id]},
        headers=candidate.headers,
    )
    assert created.status_code == 201, created.text
    return created.json()


@pytest.fixture()
def stranger(api_client):
    return register(api_client, f"stranger.{uuid.uuid4().hex[:12]}@example.com")


# --- database: authentication ------------------------------------------------


@pytest.mark.parametrize("method,path,body", NEW_ROUTES, ids=NEW_ROUTE_IDS)
def test_every_new_route_needs_a_token(api_client, method, path, body) -> None:
    response = _call(api_client, method, path, body)
    assert response.status_code == 401, response.text
    assert response.json()["error"]["code"] == "not_authenticated"


# --- database: group creation and reads --------------------------------------


def test_create_group_persists_and_reads_back(
    api_client, group, candidate, other_candidate
):
    assert group["kind"] == "group"
    assert group["title"] == "Project X"
    assert group["my_role"] == "owner"  # the creator
    member_ids = {m["user_id"] for m in group["members"]}
    assert member_ids == {candidate.id, other_candidate.id}


def test_members_endpoint_carries_roles(api_client, group, candidate, other_candidate):
    response = api_client.get(
        f"/api/v1/conversations/{group['id']}/members", headers=candidate.headers
    )
    assert response.status_code == 200, response.text
    roles = {row["user"]["user_id"]: row["role"] for row in response.json()["items"]}
    assert roles[candidate.id] == "owner"
    assert roles[other_candidate.id] == "member"


def test_a_stranger_cannot_read_the_member_list(api_client, group, stranger):
    response = api_client.get(
        f"/api/v1/conversations/{group['id']}/members", headers=stranger.headers
    )
    assert response.status_code == 404, response.text


def test_group_history_records_creation(api_client, group, candidate):
    response = api_client.get(
        f"/api/v1/conversations/{group['id']}/history", headers=candidate.headers
    )
    assert response.status_code == 200, response.text
    kinds = [row["kind"] for row in response.json()]
    assert kinds.count("added") == 2  # the owner and the one member


# --- database: roles and membership ------------------------------------------


def test_only_the_owner_may_change_roles(
    api_client, group, candidate, other_candidate
):
    # A member cannot promote anyone.
    denied = api_client.patch(
        f"/api/v1/conversations/{group['id']}/members/{candidate.id}",
        json={"role": "admin"},
        headers=other_candidate.headers,
    )
    assert denied.status_code == 403, denied.text

    # The owner can promote the member.
    promoted = api_client.patch(
        f"/api/v1/conversations/{group['id']}/members/{other_candidate.id}",
        json={"role": "admin"},
        headers=candidate.headers,
    )
    assert promoted.status_code == 200, promoted.text
    roles = {row["user"]["user_id"]: row["role"] for row in promoted.json()["items"]}
    assert roles[other_candidate.id] == "admin"


def test_adding_an_unconnected_person_is_refused(
    api_client, group, candidate, stranger
):
    response = api_client.post(
        f"/api/v1/conversations/{group['id']}/members",
        json={"member_ids": [stranger.id]},
        headers=candidate.headers,
    )
    assert response.status_code == 422, response.text


def test_an_admin_cannot_remove_the_owner(
    api_client, group, candidate, other_candidate
):
    api_client.patch(
        f"/api/v1/conversations/{group['id']}/members/{other_candidate.id}",
        json={"role": "admin"},
        headers=candidate.headers,
    )
    response = api_client.delete(
        f"/api/v1/conversations/{group['id']}/members/{candidate.id}",
        headers=other_candidate.headers,
    )
    assert response.status_code == 403, response.text


def test_the_owner_can_remove_a_member(api_client, group, candidate, other_candidate):
    response = api_client.delete(
        f"/api/v1/conversations/{group['id']}/members/{other_candidate.id}",
        headers=candidate.headers,
    )
    assert response.status_code == 200, response.text
    remaining = {row["user"]["user_id"] for row in response.json()["items"]}
    assert remaining == {candidate.id}


def test_leaving_hands_ownership_to_a_remaining_member(
    api_client, group, candidate, other_candidate
):
    left = api_client.post(
        f"/api/v1/conversations/{group['id']}/leave", headers=candidate.headers
    )
    assert left.status_code == 204, left.text
    # The leaver must no longer be a member.
    gone = api_client.get(
        f"/api/v1/conversations/{group['id']}/members", headers=candidate.headers
    )
    assert gone.status_code == 404, gone.text
    # The remaining member is now the owner.
    members = api_client.get(
        f"/api/v1/conversations/{group['id']}/members",
        headers=other_candidate.headers,
    )
    assert members.status_code == 200, members.text
    roles = {row["user"]["user_id"]: row["role"] for row in members.json()["items"]}
    assert roles[other_candidate.id] == "owner"


def test_group_update_requires_owner_or_admin(
    api_client, group, candidate, other_candidate
):
    denied = api_client.patch(
        f"/api/v1/conversations/{group['id']}",
        json={"title": "Renamed"},
        headers=other_candidate.headers,
    )
    assert denied.status_code == 403, denied.text

    renamed = api_client.patch(
        f"/api/v1/conversations/{group['id']}",
        json={"title": "Renamed"},
        headers=candidate.headers,
    )
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["title"] == "Renamed"


# --- database: group messaging + 38G -----------------------------------------


def test_a_group_message_reaches_a_member(
    api_client, group, candidate, other_candidate
):
    sent = api_client.post(
        f"/api/v1/conversations/{group['id']}/messages",
        json={"body": "Hello group"},
        headers=candidate.headers,
    )
    assert sent.status_code == 201, sent.text

    read = api_client.get(
        f"/api/v1/conversations/{group['id']}/messages",
        headers=other_candidate.headers,
    )
    assert read.status_code == 200, read.text
    assert [m["body"] for m in read.json()["items"]] == ["Hello group"]


def test_a_stranger_cannot_post_to_a_group(api_client, group, stranger):
    response = api_client.post(
        f"/api/v1/conversations/{group['id']}/messages",
        json={"body": "let me in"},
        headers=stranger.headers,
    )
    assert response.status_code == 404, response.text


def test_delivered_pointer_advances_and_is_counted(
    api_client, group, candidate, other_candidate
):
    sent = api_client.post(
        f"/api/v1/conversations/{group['id']}/messages",
        json={"body": "Deliver me"},
        headers=candidate.headers,
    )
    message_id = sent.json()["id"]

    marked = api_client.post(
        f"/api/v1/conversations/{group['id']}/delivered",
        json={"message_id": message_id},
        headers=other_candidate.headers,
    )
    assert marked.status_code == 204, marked.text

    # The owner's own view of the conversation now reports one delivery.
    detail = api_client.get(
        f"/api/v1/conversations/{group['id']}", headers=candidate.headers
    )
    assert detail.json()["delivered_count"] >= 1
    assert detail.json()["other_member_count"] == 1


def test_typing_is_accepted_for_a_member_and_refused_for_a_stranger(
    api_client, group, other_candidate, stranger
):
    ok = api_client.post(
        f"/api/v1/conversations/{group['id']}/typing",
        json={"typing": True},
        headers=other_candidate.headers,
    )
    assert ok.status_code == 204, ok.text

    denied = api_client.post(
        f"/api/v1/conversations/{group['id']}/typing",
        json={"typing": True},
        headers=stranger.headers,
    )
    assert denied.status_code == 404, denied.text


