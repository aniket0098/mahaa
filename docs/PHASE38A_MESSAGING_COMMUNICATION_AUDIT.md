# PHASE 38A - Complete Messaging & Communication Audit

**Status:** Audit complete. No application code changed in this stage.

**Method:** Direct inspection of the working tree at commit `6facbe3` plus the uncommitted
Stage 37D profile changes. Every claim names the file, function, endpoint, model or test it
comes from. The brief's assumptions were checked against the code and four of them are
wrong (Section 1.1).

**Verification baseline recorded before any implementation (Section 7):**
- `npx tsc --noEmit` -> **exit 0, zero errors.**
- `node ./scripts/run-vitest.mjs` -> **112 failed / 1122 passed / 59 skipped (1293 tests,
  81 files); 20 files failing.** All failures are pre-existing in the current (dirty)
  working tree; none were caused by this audit.

---

## 0. Scope and evidence sources

Inspected and treated as the authoritative description of what exists:

| Area | Files |
|---|---|
| Backend router | `backend/app/api/v1/router.py` |
| Messaging | `backend/app/models/messaging.py`, `services/messaging.py`, `api/v1/endpoints/messaging.py`, `schemas/messaging.py` |
| Connections | `backend/app/models/connections.py`, `services/connections.py`, `api/v1/endpoints/connections.py`, `schemas/connections.py` |
| Calls | `backend/app/models/calls.py`, `services/calls.py`, `api/v1/endpoints/calls.py`, `schemas/calls.py`, `services/livekit_tokens.py` |
| Notifications | `backend/app/models/notifications.py`, `services/notifications.py`, `api/v1/endpoints/notifications.py` |
| Discovery | `backend/app/api/v1/endpoints/users.py`, `services/lookup.py`, `schemas/users.py` |
| Realtime | `backend/app/api/v1/ws.py`, `realtime/{events,hub,runtime,messaging_events,call_events,notification_events}.py` |
| Message service | `message-service/` (models, endpoints, service, migration, README) |
| Frontend API | `src/api/{messages,connections,messageRequests,calls,notifications,users}.ts`, `queryKeys.ts` |
| Frontend realtime | `src/realtime/{client,queryBridge}.ts` |
| Frontend screens | `src/app/(candidate)/{messages,connections,home,notifications}.tsx`, `conversation/[id].tsx`, `call/[id].tsx`, `user/[id].tsx` |
| Frontend features | `src/features/{messages,conversation,calls,connection,people,notifications,home}/` |
| Config | `src/config/navConfig.ts`, `src/lib/{env,messageApiBaseUrl}.ts`, `package.json` |
| Docs | `docs/*` (incl. `MASTER_APPLICATION_AUDIT.md`, `BACKEND_API_COVERAGE.md`, `SECURITY_AND_PRIVACY_AUDIT.md`, `MASTER_DEVELOPMENT_ROADMAP.md`, `THREE_LEVEL_QUALITY_STANDARD.md`) |

Baseline raw output saved to `_p38a_typecheck.txt` and `_p38a_vitest.txt` at the repo root.

---

## 1. Existing functionality (verified against the code)

### 1.1 Corrections to the brief's assumptions

1. **There is no `apps/` directory.** Backend is `backend/`; the mobile app is `src/`.
   `src/api/connections.ts` still references `apps/api/...` in a comment - that comment is
   stale. A third service `message-service/` and `services/learn-service/` also exist.
2. **`src/api/messages.ts` and `src/api/connections.ts` exist** and are bound to screens
   (the brief, copied from an old spec, says they do not).
3. **The messaging screens are real, not `StageScreen` notices.** `/messages`,
   `/conversation/[id]`, `/connections`, `/notifications`, `/user/[id]` and `/call/[id]`
   are all bound to real endpoints.
4. **Calling is not "to be investigated from scratch".** A complete server-side call
   lifecycle and a full client *signalling* screen already exist. The only missing piece is
   the client media transport: **no WebRTC / LiveKit client package is installed**
   (`package.json` has neither; `git grep` for `livekit` in `src/` returns zero hits).

### 1.2 Working end-to-end today

- **Connections lifecycle (complete).** `POST /connections`, `accept`, `decline`, `cancel`,
  `DELETE /connections/{id}`, `GET /connections?status=`. Enforced by a sorted-pair unique
  index and a `(status='pending') = (responded_at IS NULL)` CHECK. Screens: Home search rows
  (`PeopleSearchResults`), public profile (`PersonConnectionAction`), and `/connections`
  (Incoming / Sent / Connected sections, each wired to the real verbs).
- **People discovery by lookup (partial).** `GET /users/lookup?query=` searches display name,
  exact `@username` and exact `public_id`, honouring the `discoverable` flag. Wired into the
  Home header (`DashboardHeader` -> `usePeopleSearch`, 300 ms debounce, min 2 chars).
- **1:1 messaging (functional, basic UI).** Seven routes under `/conversations` and
  `/messages` (Section 2). `/messages` lists threads (All / Unread / Requests);
  `/conversation/[id]` renders bubbles, day separators, "Load older" keyset paging, an
  emoji picker, image/video attachments, a long-press Copy/Edit/Delete menu, soft-delete
  tombstones and an "Edited" marker.
- **Message requests (separate microservice).** `message-service` owns `message_requests`
  and five routes; the Requests tab and `useMessageRequests` are wired to it.
- **Notifications (functional inbox).** `GET /notifications`, `unread-count`, `read`,
  `read-all`, plus device registration. The Home bell badge uses the server count.
- **Realtime transport (solid foundation).** Authenticated `GET /api/v1/ws?token=`, with an
  in-process hub + Redis bus, heartbeat, reconnecting client with backoff, app-state
  recovery, `event_id` dedup, and a narrow query-cache bridge that invalidates targeted keys.
- **Call signalling (complete server + client signalling UI; NO media).** `POST
  /conversations/{id}/calls`, `accept/reject/cancel/end`, `GET /calls/{id}`,
  `GET /calls/{id}/token` (LiveKit), `GET /conversations/{id}/calls`. The `/call/[id]` screen
  implements the full state machine but on reaching `joining` mints a LiveKit token and then
  honestly reports "this build has no voice or video module yet" rather than faking a connect.

### 1.3 Not present anywhere in the code (confirmed by search)

Group chat; reactions; reply/quote; forward; pin; message search (in-thread or global);
typing indicators; presence / online / last-seen; non-image/video attachments (documents,
PDF); upload progress; message reporting; blocking; messaging privacy settings (read
receipts, last-seen visibility, typing visibility, auto-download); search history / recent
searches; archived-conversation UI (DB columns exist but no route or UI changes them); muted
UI (same); messaging-specific rate limiting; client media transport for calls. Section 8
maps these to stages 38B-38J.

---

## 2. Existing backend endpoints (complete inventory)

All paths are under `/api/v1`. Auth is the shared JWT via `CurrentUser`; there is **no
candidate-only restriction** on any communication route (an employer answering a candidate
is the point).

### 2.1 Messaging - `endpoints/messaging.py` (7 routes)

| Method | Path | Authz rule (enforced in `services/messaging.py`) |
|---|---|---|
| GET | `/conversations` | Membership only; the query joins the caller's own member row. Keyset page `{items,next_cursor,has_more}`. |
| POST | `/conversations` | Requires an `accepted` `Connection` **and** target `allow_messages`; one 403 for both (anti-probing). `direct_key` = `min:max`. 201 created / 200 reused. |
| GET | `/conversations/{id}` | Member only; non-member -> 404. |
| GET | `/conversations/{id}/messages` | Member only. `cursor` (older) and `since` (poll) keyset. 404 for a foreign message id. |
| POST | `/conversations/{id}/messages` | Sender is always `current_user`; `extra="forbid"` blocks a client-supplied sender. Idempotent on `client_message_id`. Attachment must be the caller's own image/video. |
| POST | `/conversations/{id}/read` | Moves the caller's own pointer forward only. |
| DELETE | `/messages/{id}` | Sender only, soft delete (tombstone keeps its slot). |
| PATCH | `/messages/{id}` | Author only, text only, server stamps `edited_at`. Non-author/unknown/deleted -> 404. |

### 2.2 Connections - `endpoints/connections.py` (6 routes)

`GET /connections?status=` (bare array, both directions via `is_outgoing`); `POST
/connections` (self -> 422, duplicate pending -> 200, already accepted -> 409, declined/
canceled -> revived on the same row); `POST /connections/{id}/accept|decline|cancel`;
`DELETE /connections/{id}` (accepted only). No `PATCH`; the status is a state machine, not a
settable field. There is deliberately no `/connections/requests` or `/sent`.

### 2.3 Notifications - `endpoints/notifications.py`

`GET /notifications` (keyset, `?unread_only=`, real `total`), `GET
/notifications/unread-count`, `POST /notifications/{id}/read`, `POST /notifications/read-all`,
`POST /notifications/devices`, `DELETE /notifications/devices/{id}`. **No route creates a
notification** - every notification is a server-side side effect. Chat `message` type is
filtered out of the list/badge/read-all here and lives in the Messages section instead.

### 2.4 Discovery / profile - `endpoints/users.py`

`GET /users/me`, `PATCH /users/me`, `GET /users/me/username/availability`, `POST
/users/me/password`, `POST /users/me/deactivate`, `DELETE /users/me`; and the discovery pair
`GET /users/lookup?query=` (bare array, cap 20, name only reaches `discoverable`, exact
handle/public_id always resolves) and `GET /users/{public_id}` (privacy-filtered
`PublicProfile`, `response_model_exclude_unset=True`). **Route order matters**: `/users/lookup`
is registered before `/users/{public_id}`.

### 2.5 Calls - `endpoints/calls.py`

`POST /conversations/{id}/calls` (callee = the other member, derived; one live call per
conversation via a partial unique index; 201 created / 200 reused; `_assert_free` refuses a
busy participant); `POST /calls/{id}/accept|reject|cancel|end`; `GET /calls/{id}`; `GET
/calls/{id}/token` (LiveKit, 503 when unconfigured, 409 when terminal); `GET
/conversations/{id}/calls` (offset page with `total`). Reaper `expire_stale` turns an
unanswered ring into `EXPIRED` (missed call).

### 2.6 Message service - `message-service/` (separate FastAPI app, shares the DB)

Owns only `message_requests`, five routes: `GET /message-requests?status=&limit=`,
`GET /message-requests/count`, `POST /message-requests`, `POST
/message-requests/{id}/accept`, `POST /message-requests/{id}/reject`, plus `/health` and
`/ready`. **REST only - no WebSocket** (confirmed). Same JWT (secret/issuer/audience must
match the main backend). A message request is *not* a connection request.

### 2.7 Realtime - `api/v1/ws.py`

`GET /api/v1/ws?token=<jwt>` (single WebSocket route). Token in the query string because a
browser/RN `WebSocket` cannot set an `Authorization` header; never logged.

---

## 3. Existing database models, constraints and indexes

| Table | File | Key columns | Constraints / indexes worth knowing |
|---|---|---|---|
| `conversations` | `models/messaging.py` | `created_by`, `last_message_at`, `last_message_id`, `direct_key` | `direct_key` (String(73), `min:max`) is **UNIQUE and NULLABLE** - the uniqueness is the 1:1 race guarantee; NULL is reserved for future groups. Index `ix_conversations_last_message_at (... DESC NULLS LAST)`. |
| `conversation_members` | `models/messaging.py` | composite PK `(conversation_id, user_id)`; `joined_at`, `last_read_message_id`, `muted`, `archived` | The PK **is** the membership rule. `muted`/`archived` exist but **no route or UI changes them**. Index on `(user_id, conversation_id)`. |
| `messages` | `models/messaging.py` | `conversation_id`, `sender_id`, `body` (NOT NULL, may be `""`), `media_id`, `client_message_id`, `edited_at`, `deleted_at`, `deleted_by` | Unique `(conversation_id, sender_id, client_message_id)` for idempotent retries. Index `(conversation_id, created_at, id)` for keyset. **No reply/pin/reaction/forward columns.** |
| `connections` | `models/connections.py` | `requester_id`, `addressee_id`, `status`, `responded_at` | CHECKs `no_self_connection`, `(status='pending')=(responded_at IS NULL)`. Unique on `(LEAST,GREATEST)` of the pair. Indexes on `(addressee_id,status)` and `(requester_id,status)`. |
| `calls` | `models/calls.py` | `conversation_id`, `room_name` (UNIQUE, opaque UUID), `caller_id`, `callee_id`, `mode`, `status`, `answered_at`, `ended_at`, `ended_by` | CHECK `no_self_call`; partial unique index **one live call per conversation**; `created_at` uses `clock_timestamp()`. |
| `notifications` | `models/notifications.py` | `user_id` (CASCADE), `type`, `actor_id` (SET NULL), `target_type`, `target_id` (no FK), `title`, `body`, `data` (jsonb), `is_read` | `NotificationType` is a real PostgreSQL enum. Two indexes (partial unread, and `(user_id,created_at,id)`). **No `incoming_call`/`missed_call` types** yet. |
| `user_devices` | `models/notifications.py` | `user_id`, `push_token`, `platform`, `is_active`, `last_seen_at` | Unique `(user_id, push_token)`; token treated as a credential. |
| `message_requests` | `message-service/app/models/message_request.py` | `sender_id`, `recipient_id`, `status`, `note`, `responded_at` | CHECKs `no_self_request`, `responded_at_matches_pending`, `status_is_known`. Partial unique index on `(sender,recipient) WHERE status='pending'`. Same DB, owned by the message service. |
| `profile_privacy` | (profile domain) | `discoverable`, `allow_messages`, ... | Gates name search (`discoverable`) and `POST /conversations` (`allow_messages`). Default `discoverable=true` (map: `c1a2b3d4e5f6_phase_23_discoverable_default.py`). |

Migrations live in `backend/alembic/versions/` (21 files; messaging = `744983a39587_phase_5_messaging.py`,
calls = `b7d2f8c41a93_phase_14_calls.py`) and `message-service/alembic/versions/`.

---

## 4. Existing WebSocket events

Defined in `backend/app/realtime/events.py` (`EventType`, `KNOWN_EVENT_TYPES`,
`BROADCAST_EVENT_TYPES`). Envelope: `{event_id, event_type, occurred_at,
recipient_user_id, topic, payload}`. `event_id` is generated at publish time (no event log);
`topic` exists but is unused/unauthoritative.

| Event | Direction | Recipient | Published by | Notes |
|---|---|---|---|---|
| `connection.opened` / `connection.closed` | server -> socket | the socket | `hub.opened_notice` | transport lifecycle |
| `system.ping` | server -> socket | the socket | ws heartbeat | client replies `{type:'pong'}`; not an event |
| `message.created` | to the **other** member | derived from membership | `services/messaging.send` after commit | payload: `message_id, conversation_id, sender_user_id, created_at, body, client_message_id` |
| `message.updated` | to the other member | membership | `services/messaging.edit` after commit | payload: `message_id, conversation_id, sender_user_id, edited_at, body` |
| `conversation.read` | to the other member | membership | `services/messaging.mark_read` after commit | payload: `conversation_id, reader_user_id, last_read_message_id, read_at` |
| `notification.created` | to the recipient | `notification.user_id` | `realtime/notification_events.publish_for` after commit | payload mirrors `NotificationRead` |
| `call.incoming` | to the callee | the other member | `services/calls.start` after commit | identifiers only, **no token** |
| `call.accepted` | to the caller | the other member | `services/calls.accept` after commit | caller's cue to fetch a token |
| `call.ended` | to the other member | both sides (reaper sends both) | accept/reject/cancel/end/expire | one type, `status` distinguishes the outcome |
| `post.created/updated/deleted`, `story.created` | **broadcast** | every connected member | content events | the only broadcast types |

**Dispatch rule** (`hub.deliver`): a named `recipient_user_id` is delivered to that user;
an untargeted event is dropped **unless** its type is in `BROADCAST_EVENT_TYPES`. There is no
client-side subscription - a socket cannot ask for a conversation or topic.

**Not present:** typing, presence, message.deleted, group membership events, message
reactions, delivery receipts (`delivered`), and any call media/quality event.

---

## 5. Existing frontend screens and feature modules

All messaging screens live in the **candidate** tree only. There is **no employer or college
messaging UI** (employer `/employer/messages` and `/employer/notifications` are declared in
`navConfig.ts` with `implemented:false`, i.e. honest notices).

| Route (candidate tree) | File | Bound to |
|---|---|---|
| `/messages` | `app/(candidate)/messages.tsx` | `GET /conversations` + message-service requests; 3 internal tabs (All/Unread/Requests) |
| `/conversation/[id]` | `app/(candidate)/conversation/[id].tsx` | fetchConversation + listMessages + send/edit/delete/read |
| `/call/[id]` | `app/(candidate)/call/[id].tsx` | fetchCallRow + accept/reject/cancel/end + callToken (signalling only) |
| `/connections` | `app/(candidate)/connections.tsx` | `GET /connections` + accept/decline/cancel + `openConversation` |
| `/notifications` | `app/(candidate)/notifications.tsx` | `useNotifications` (list/count/read/read-all) |
| `/user/[id]` | `app/(candidate)/user/[id].tsx` | `fetchPublicProfile` + `PersonConnectionAction` |
| `/home` | `app/(candidate)/home.tsx` | `DashboardHeader` search -> people + skills |

Feature modules and their responsibilities:

- `features/messages/`: `messageSections.ts` (+ tests), `MessageSectionTabs`, `MessageSearchField`,
  `RequestCard`, `ConnectionSeedRow`, `useMessageRequests.ts`.
- `features/conversation/`: `conversationModel.ts` (pure: sides, day separators, `canSend`,
  `canEdit`/`canDelete`, `isDeleted`, `isEdited`), `emoji.ts`, `useKeyboardVisible.ts`.
- `features/calls/`: `callMachine.ts` (pure `CallScreenState` machine + `endedReason`),
  `useCalls.ts` (`useStartCall`, `useAcceptCall`, `useFinishCall`).
- `features/connection/`: `connectionState.ts`, `connectionList.ts` (`partitionConnections`),
  `connectionHints.ts`, `useApiConnection`, `useAuthorConnection`, `ApiConnectionPanel`.
- `features/people/`: `peopleSearch.ts` (`derivePersonConnectionState`, `personAction`,
  `excludeSelf`), `usePeopleSearch.ts`, `usePersonConnection.ts`, `PeopleSearchResults.tsx`,
  `PersonConnectionAction.tsx`.
- `features/notifications/`: `notificationModel.ts` (`notificationAction`, badge helpers,
  `isAppNotification`), `useNotifications.ts`, `NotificationBell.tsx`.

The conversation screen (`app/(candidate)/conversation/[id].tsx`, ~2227 lines) is a single large
file containing header, bubbles, media, composer, menus and dialogs. **It is the primary
candidate for decomposition in 38D/38I** and must be read in full before any edit.

---

## 6. Existing frontend API integration and query keys

API modules (all via the single `apiClient` in `src/api/client.ts`; the message service uses a
second `createApiClient(env.messageServiceBaseUrl)`):

| Module | Functions |
|---|---|
| `src/api/messages.ts` | `listConversations`, `openConversation`, `fetchConversation`, `listMessages`, `sendMessage`, `markConversationRead`, `deleteMessage`, `editMessage` |
| `src/api/connections.ts` | `listConnections`, `sendConnectionRequest`, `acceptConnection`, `declineConnection`, `cancelConnection`, `removeConnection` |
| `src/api/messageRequests.ts` | `listMessageRequests`, `fetchPendingRequestCount`, `sendMessageRequest`, `acceptMessageRequest`, `rejectMessageRequest` |
| `src/api/calls.ts` | `startCall`, `acceptCall`, `rejectCall`, `cancelCall`, `endCall`, `callToken`, `fetchCallRow`, `listCalls` |
| `src/api/notifications.ts` | `listNotifications`, `unreadCount`, `markNotificationRead`, `markAllNotificationsRead`, `connectionIdFromNotification` |
| `src/api/users.ts` | `lookupUsers`, `fetchPublicProfile`, `fetchMe`, `updateMe`, ... |

Query keys: stable keys live in `src/api/queryKeys.ts` (`connections()`, `connectionsRoot`,
`userLookup(query)`, `publicProfile(publicId)`, `me`, `avatarDependent`, `messageRequests*`).
**Messaging/notification/call keys live in `src/realtime/queryBridge.ts`**
(`messagingQueryKeys`, `notificationQueryKeys`, `callQueryKeys`) and are **not** re-declared in
`queryKeys.ts` on purpose - a second identical key would split the cache.

Realtime bridge (`src/realtime/queryBridge.ts`) responsibilities:
- `applyRealtimeEvent` invalidates narrow keys per event (never a blanket invalidate).
- `catchUpMessagingAfterReconnect` marks conversations + notifications + content stale on a
  genuine `closed -> open` transition.
- `onIncomingCall` / `onCallAccepted` / `onCallEnded` pub/sub for the call screens (the socket
  routes; REST is the authority); `applyCallEvent` also invalidates call history + list.

**Gap:** `message.created`/`conversation.read` **invalidate** rather than upsert. There is no
optimistic append and no delivery-state model, so a thread refreshes via a full refetch of the
page - acceptable today, insufficient for 38C's delivery states and 38D's realtime feel.

---

## 7. Existing bugs and the test baseline

### 7.1 Baseline (recorded before any change)

- `npx tsc --noEmit` -> **exit 0, 0 errors, 0 lines of output.**
- `node ./scripts/run-vitest.mjs` -> **exit 1**; `Test Files 20 failed | 59 passed | 2
  skipped (81)`; `Tests 112 failed | 1122 passed | 59 skipped (1293)`.

This is **pre-existing**: the working tree is dirty (git status shows ~20 modified files plus
~20 untracked files from the uncommitted Stage 37D profile work), and the failures are in
files untouched by this audit. It is the honest baseline Stage 38 must not regress.

**Failing test files:** `src/auth/routing.test.ts`, `src/config/routeTree.test.ts`,
`src/features/composer/video.test.ts`, `src/features/conversation/conversationSafeArea.test.ts`,
`src/features/feed/demoIsolation.test.ts`, `src/features/feed/feedAutoplayWiring.test.ts`,
`src/features/feed/postDelete.test.ts`, `src/features/home/homeCreatePost.test.ts`,
`src/features/learn/courseDetailWiring.test.ts`, `src/features/learn/lectureWiring.test.ts`,
`src/features/learn/myLearningWiring.test.ts`, `src/features/messages/attachmentWiring.test.ts`,
`src/features/messages/conversationNavWiring.test.ts`,
`src/features/notifications/acceptanceWiring.test.ts`,
`src/features/notifications/messageIsolation.test.ts`,
`src/features/people/peopleSearchWiring.test.ts`,
`src/features/stories/storyViewerWiring.test.ts`, `src/lib/mediaUrls.test.ts` (plus two files
whose names the console truncated).

### 7.2 Two classes of pre-existing failure (important for 38 planning)

1. **"Wiring" tests are content-assertion tests.** They read a source file as text and assert
   it `toContain(...)` specific strings (e.g. `storyViewerWiring.test.ts` asserts the viewer
   contains `BackHandler.addEventListener(`). These break whenever the asserted source text
   changes - so **any 38D/38I edit to `conversation/[id].tsx` risks failing
   `attachmentWiring.test.ts`, `conversationNavWiring.test.ts`, `acceptanceWiring.test.ts`,
   `messageIsolation.test.ts` and `peopleSearchWiring.test.ts`.** They must be read before
   those files are touched, and updated alongside any intentional text change.
2. **Structural failures in `routeTree.test.ts` (3):** "resolves the stage screen back action
   from the role, not a fixed path", "always renders a back control", "candidate: every detail
   screen offers a way back". This suite compares `navConfig.ts` against files on disk in both
   directions. Because Stage 38 adds routes (groups, search, settings, blocked users), **every
   new screen must be added to `navConfig.ts` in the same change**, and these three existing
   failures should be resolved as part of the 38 work (likely fallout from the uncommitted
   Stage 37D screens).

### 7.3 Known functional defects found by inspection

- `src/api/connections.ts` and `src/api/messages.ts` reference `apps/api/...`, a path that does
  not exist. Documentation drift, not a runtime bug.
- `services/messaging.py::send` derives `recipient` with `next(...)` over `_sorted_members`,
  assuming exactly one non-caller member. **This is a hard blocker for 38E**: the moment a
  group exists it raises `StopIteration`. Same 1:1 assumption in `mark_read` and `edit`.
- No optimistic UI: a send shows nothing until the server's 201/200 lands, so on a slow link
  the composer looks stalled (addressed in 38C/38D).

---

## 8. Missing functionality, mapped to stages 38B-38J

| Stage | Missing today | Backend work | Frontend work |
|---|---|---|---|
| 38B Discovery/connections | Search history / recent searches; "suggested people"; richer result rows (lookup returns only `role`); no server pagination on lookup. The connection lifecycle itself is **complete** and accepted-side messaging permission already works. | Optional richer lookup fields + a suggestions endpoint. | Search history store, suggestion UI, richer rows. |
| 38C Backend + realtime foundation | A delivery lifecycle (`sent/delivered/read/failed`) distinct from optimistic state; typing/presence events; group broadcast; upsert-on-socket (today it invalidates); client use of the existing `?since=` poll; message search. | `delivered` per-member pointer, typing/presence events, search endpoint + index. | Optimistic send + delivery-state UI; socket upsert. |
| 38D Private messaging UX | List: pinned/muted/archived/sort/filter + per-row delivery state. Actions beyond copy/edit/delete (reply, forward, react, pin, report, multi-select). Message search. Attachments limited to image/video. No upload progress. | `muted`/`archived` mutation routes; reactions/reply/pin tables; search; document/PDF attachments + validation; edit history. | Large: list features, expanded action sheet, reply previews, search UI, attachment pipeline with progress. |
| 38E Group chat | **Everything.** `direct_key NULL` is reserved but no group create/membership/roles/routes/events exist. | Group creation, membership lifecycle, roles (owner/admin/member), membership events, group read semantics. **Also fix the `next(...)` 1:1 assumption (Section 7.3).** | Group create flow, group info/settings, member management, admin indicators. |
| 38F Voice/video calling | Client **media transport** (server signalling + LiveKit tokens are complete). Requires a LiveKit RN client via a dev build + STUN/TURN (LiveKit). | MVP needs none; optionally call notifications. | Install LiveKit RN; wire `joining`/`connected`; permissions; controls; real media. |
| 38G Notifications + presence | `incoming_call`/`missed_call` notification types (enum migration); presence (online/last-seen/typing); grouping; deep-link to the exact conversation. | Enum migration + emitters; presence events; presence privacy. | Call notifications; presence UI; deep links. |
| 38H Settings/privacy | Blocking; read-receipt/last-seen/typing visibility; media auto-download; report user/message; messaging rate limits. The `muted`/`archived` columns are unused. | Blocking table + enforcement across messaging/calls/search; persist settings in `profile_privacy`; report table; rate limits. | Settings screens under `/settings`; block/report affordances. |
| 38I Design refinement | Consistent skeleton/empty/error states; shared `MessageBubble`/`ConversationRow`; decomposition of the 2227-line conversation screen; accessibility pass; restrained motion. | None. | Refactor + shared components; tokens only. |
| 38J Integration audit | End-to-end journeys unverified (no device); backend runtime blocked locally (Section 13). | Test additions. | Node-runnable journey tests. |

---

## 9. Security gaps (and what is already strong)

**Already strong (do not weaken):**
- Server-derived identity everywhere: sender/actor/recipient/participant are never taken from a
  request body. Write schemas use `extra="forbid"`.
- Anti-enumeration: non-member / non-owner / unknown id collapse to one 404 across messaging,
  connections, calls and notifications. 403 only for "not connected / messages off" (deliberately
  indistinguishable) and a few call transitions.
- Conversation ownership via composite-PK membership; membership is part of each query.
- Idempotency: `client_message_id` unique index, sorted-pair connection index, one-live-call
  partial index.
- WS auth re-reads the user so a deactivated account cannot hold a socket; the token is never
  logged; there is no client-driven subscription.
- LiveKit tokens are short-lived, room-scoped, identity-scoped, minted on demand, never stored
  and never put in a socket payload.
- Media on a message must be the sender's own asset and image/video only; served via the same
  authenticated `GET /media/{id}` route (no public URL).

**Gaps:**
1. **No blocking.** There is no way to stop a user messaging or calling you; `allow_messages` is
   the only coarse control.
2. **No rate limiting on messaging/calls/message-requests** (`core/rate_limit.py` exists - verify
   whether messaging routes opt in; a burst of `POST /messages` or `POST /conversations` is not
   obviously limited).
3. **No messaging privacy settings** (read receipts, last-seen, typing visibility) - nothing to
   enforce because nothing exists.
4. **No report/abuse workflow** for messages or users.
5. **`message_requests` is a second service sharing the DB**; a JWT/config drift (secret, issuer,
   audience) silently breaks it. It has no `GET /message-requests/{id}` and no group/rate limits.
6. **No WS subscription validation** because there is no subscription - this is a strength now but
   must stay true when groups add "subscribe to conversation X".
7. **Attachment MIME/size**: messaging reuses the media pipeline; document/PDF support (38D) must
   validate MIME and size server-side and never trust the client's filename/MIME.
8. **`conversation_members.muted`/`archived`** are echoed to the client but never writable - fine
   today, but 38D's "mute/archive" UI must not become a cosmetic toggle.

---

## 10. Design weaknesses (UI/UX)

- Conversation list rows are `Card`-wrapped with a single preview line and a count badge; no
  pinned/muted/typing/last-status indicators, no sort/filter, no mute/archive affordances.
- No typing indicator, unread separator, or scroll-to-latest button in the thread.
- The composer is functional but has no attachment sheet with progress, no character counter, no
  draft persistence across navigation (draft survives an in-place failure only).
- The message action sheet is a hand-rolled scrim + card, not the shared bottom-sheet pattern;
  animations are minimal and some interactions lack `useReducedMotion` consideration
  (`src/lib/useReducedMotion.ts` exists - check it is used in new surfaces).
- The 2227-line conversation screen mixes data, layout, media and dialogs - a maintainability and
  review risk, and the main cause of fragile "wiring" test coupling.
- Employer/college have no messaging surface at all - a cross-role gap the brief expects
  ("Candidate and employer navigation are never mixed", but both need messaging).

---

## 11. Reusable components and foundations to build on

- UI kit (`src/components/ui/`): `Screen`, `Card`, `Button`, `Avatar`, `AppText`, `AppIcon`,
  `Badge`, `Skeleton`/`SkeletonCard`, `StatusBanner`, `SectionHeader`, `SwitchRow`, `TextField`,
  `ProgressMeter`. **All messaging UI must use these plus `src/theme/tokens.ts` - no raw hex.**
- Pure models to extend (the established pattern): `conversationModel.ts`, `callMachine.ts`,
  `peopleSearch.ts`, `connectionState.ts`, `connectionList.ts`, `notificationModel.ts`,
  `messageSections.ts`. Every new rule belongs in a pure module with a Node test.
- `apiClient` (`src/api/client.ts`) + `ApiError` (`src/api/errors.ts`) + `queryKeys.ts` +
  `realtime/queryBridge.ts` key registry.
- `useKeyboardVisible.ts`, `emoji.ts`, `MediaViewer` (`features/feed/`), `authenticatedImageSource`
  / `loadPlayableVideoUri` (`api/media.ts`), `uploadPickedMedia` (`api/media.ts`).
- Backend: `CurrentUser`/`DbSession` deps, `ApiError`/`ErrorCode`/`error_detail`, keyset cursor
  helpers in `services/messaging.py`, `_find_member`, `_unread_counts`, `notifications.emit` +
  `notification_events.publish_for` (the transactional notification pattern), `push.dispatch`.

---

## 12. Required database changes (by stage, non-breaking)

| Stage | Change | Notes |
|---|---|---|
| 38B | None required. Optionally widen lookup/read fields (derivable from existing `users.designation` + profile sections). | Lookup already returns `role`; richer rows need a join or a wider `UserSummary`. |
| 38C | `conversation_members.delivered_message_id` (nullable, no FK - mirror `last_read_message_id`); message search index (`pg_trgm` or a generated `tsvector` on `messages.body`). | Both additive and nullable -> safe, reversible. |
| 38D | New tables `message_reactions`, self-FK `messages.reply_to_message_id`, `pinned_messages`; allow `document` kind on the messaging attachment path; make `pinned`/`muted`/`archived` writable. | Prefer a self-FK + a reactions table over denormalised columns. |
| 38E | Group support: `conversations.kind`/`title`/`image_media_id`; `conversation_members.role` (owner/admin/member); a membership history table. `direct_key` is already NULL-able + UNIQUE. | The model docstring already anticipates groups. |
| 38F | None for MVP (calls + tokens exist). Optional call-notification enum values. | Media is client-side. |
| 38G | Migrate `NotificationType` to add `incoming_call`/`missed_call` (and `message_request`); presence may be Redis-only or a privacy-gated `users.last_seen_at`. | Enum widening is an `ALTER TYPE`; the codebase deliberately excluded these types. |
| 38H | New tables `blocks`, `reports`; add communication-privacy columns to `profile_privacy` (or a new `communication_settings`). | Blocking must be enforced in every path, not hidden in the UI. |
| 38I/38J | None. | Refactor + tests. |

Every migration must be additive/nullable where possible, preserve existing rows, and ship a
matching Alembic revision (backend or message-service, whichever owns the table).

---

## 13. External service dependencies and verification limits

| Dependency | Status | Impact |
|---|---|---|
| PostgreSQL (Neon, shared by backend + message-service) | Required; **not reachable in this sandbox** | **Backend runtime verification is blocked here.** Only static inspection is possible; `pytest` cannot run without DB credentials. Document this - do not claim backend tests passed. |
| Redis (`REDIS_URL`) | Optional; local mode uses `LocalEventBus` (single-process) | Cross-instance realtime needs Redis in production. |
| Expo push (FCM/APNs) | Via `expo-notifications` + `user_devices` | Push verification needs a device. |
| **LiveKit** | Backend tokens implemented; `livekit_url/api_key/api_secret` unset by default -> token endpoint returns **503** | Voice/video needs (a) a LiveKit server + credentials, (b) a React Native LiveKit client via a **dev build**, (c) STUN/TURN (LiveKit provides it). Cannot be exercised without real devices. |
| Physical Android/iOS device | Deferred by project policy | Keyboard, call media and gestures can be implemented to spec but not *verified*. |

**Honesty rules for stage reports:** Python compile checks are not "backend tests passed". A call
button that opens a screen is not a working call. No device compatibility may be claimed without a
device.

---

## 14. Recommended implementation architecture

1. **Extend, do not replace.** The backend messaging/connections/calls/notifications stack is
   unusually complete and tested. Stage 38 is mostly *additive*: new columns/tables, new event
   types, new routes following the existing service-layer-permission pattern, and a frontend that
   consumes them.
2. **One realtime architecture.** Keep `ws.py` + `hub` + Redis bus. Add event types to
   `KNOWN_EVENT_TYPES`; for group/fan-out decide explicitly targeted vs broadcast - never add a
   client subscription that names a conversation.
3. **Upsert from events where it pays.** For 38C/38D move from "invalidate" to writing
   `message.created` into `['conversations', id, 'messages']` (dedup on `message_id`/
   `client_message_id`), keeping REST authoritative and leaving the invalidate path for reconnect
   catch-up.
4. **Pure models + Node tests first.** Every new rule (delivery state, group permissions, block
   matrix, search ranking) lands in a `features/**/*.ts` pure module with a `*.test.ts`; screens
   stay thin.
5. **Server is the sole authority.** Connection state, unread counts, group roles, presence
   visibility and block enforcement are server-derived. The client renders, never decides.
6. **Group = the same conversation model with NULL `direct_key`.** Add `role` and a `kind`;
   replace the `next(...)` single-recipient assumption with "all other members".
7. **Blocking is enforced in the service layer** in every path (open conversation, send, call,
   lookup, search, notification emit), not hidden in the UI.
8. **LiveKit for calls.** Keep the token endpoint as the only credential source; add
   `@livekit/react-native` (+ peers) via a dev build in 38F. Do not add a second signalling channel.
9. **Route inventory discipline.** Every new screen is added to `src/config/navConfig.ts` in the
   same commit (`routeTree.test.ts` fails otherwise). Messaging stays in the correct role tree;
   candidate/employer trees are never mixed.

---

## 15. Stage dependencies and recommended order

Hard dependencies:
- **38C depends on nothing new** and unblocks 38D + 38E (delivery states, upsert).
- **38E depends on 38C** (group events + the 1:1 recipient-assumption fix).
- **38F depends on the existing call signalling** (already present) and is otherwise independent -
  the highest-risk stage, because it needs devices + LiveKit.
- **38G depends on 38E** (group notifications) and the enum migration.
- **38H depends on 38D/38E** (blocking must cover reactions, groups, calls).
- **38I/38J depend on all of the above.**

Recommended order: **38B -> 38C -> 38D -> 38E -> 38G -> 38H -> 38I -> 38F -> 38J**, with 38F pulled
earlier only if LiveKit infrastructure + devices become available, since it is the only stage gated
on external infrastructure rather than code.

**38A is complete. Recommended next stage: 38B** (connection/discovery ecosystem), which is largely
frontend work over an already-complete backend relationship model.

---

*End of Stage 38A audit.*









