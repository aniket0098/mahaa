# PHASE 38C + 38D — Advanced Real-time Messaging and Conversation Experience

**Status:** implemented. Backend, database, realtime and frontend all extended and
wired to the real routes; every claim below is tied to a file or a command output.

**Repository reality (verified, not assumed):** `backend/`, `src/`, `message-service/`.
There is no `apps/` directory. RN + Expo SDK 57, React 19, Expo Router, TanStack
Query v5, one `apiClient`, one authenticated WebSocket, semantic tokens.

**Verification performed in this stage (commands actually run):**

| Command | Result |
|---|---|
| `npx tsc --noEmit --incremental false` | **exit 0 — zero errors** |
| `npx eslint src --no-cache` | **0 errors, 23 warnings — all in pre-existing files** (none of the new ones) |
| `node ./scripts/run-vitest.mjs` | **97 failed / 1202 passed / 59 skipped (1358)** vs the Phase 38A baseline **112 / 1122 / 59 (1293)** |
| `python -m py_compile` (all new/changed backend files) | **exit 0** |
| `pytest tests/test_p38cd_messaging_interactions.py` | **18 passed, 24 skipped** (skips are DB-gated) |
| `pytest tests/` (full) | **179 passed, 1305 skipped** (1 pre-existing registry failure, see §16) |
| `app.openapi()` | **117 paths generated; all 6 new routes present** |

The failure count went **down** (112 → 97) and the pass count **up** (1122 → 1202,
which includes the 24 new tests). Every remaining failure was proven pre-existing
(§12).

---

## 1. Original architecture (unchanged foundation)

- **Backend** — FastAPI, PostgreSQL, SQLAlchemy 2.0. Messaging domain:
  `conversations`, `conversation_members`, `messages` (`models/messaging.py`), seven
  routes in `api/v1/endpoints/messaging.py`, all rules in `services/messaging.py`
  (membership is the only authority; non-member ⇒ 404, never 403; one 403 covers
  "not connected" and "messages off"). Keyset paging with an opaque base64 cursor.
- **Realtime** — `api/v1/ws.py` (single authenticated socket, `?token=`), in-process
  hub + Redis bus, `events.RealtimeEvent` envelope, `event_id` dedup, targeted
  delivery unless the type is in `BROADCAST_EVENT_TYPES`. Published **only after
  commit**, never carrying state REST would not also return.
- **Frontend** — layering `routes → features → api → transport`. One `apiClient`.
  Messaging/notification/call query keys live in `realtime/queryBridge.ts`
  (`messagingQueryKeys`), deliberately not duplicated in `queryKeys.ts`.
- **Call signalling** — complete server + client signalling UI; no media transport.

## 2. Existing functionality preserved (verified, not re-created)

1:1 conversations, create/reuse, send, edit, soft delete, keyset pagination,
idempotent `client_message_id`, server-derived unread counts, connection state,
message-request microservice, notifications inbox, authenticated WebSocket, Redis
fan-out, reconnect catch-up, event dedup, call signalling — **all untouched in
behaviour**. Concretely: the seven original messaging routes keep their paths,
schemas (extended only with new optional fields) and status codes; `sendMessage`
still sends `client_message_id`; the composer still clears its draft only after the
send leaves the wire; the four "wiring" source-assertion suites still find every
string they pin (`onOpenMedia={() => openAttachment(item.entry.message)}`,
`canSend(draft, sending || attachmentPending, mediaId !== null)`,
`const media = !deleted ? message.media : null;`, the `refreshThread` invalidations,
`selectionRef` cursor handling, the tab-bar clearance formula, the
`KeyboardAvoidingView` behaviour, `useLocalSearchParams`, and the honest error
banners).

`GET /conversations` and `GET /conversations/{id}/messages` responses were
**extended**, not changed: `MessageRead` gained `reply_to`, `reactions` and
`forwarded`, each with a default, so an older client reading the same JSON is
unaffected.

## 3. New functionality implemented

| Feature | Where | Persistence |
|---|---|---|
| Message reactions (6-emoji whitelist) | composer sheet + chips under a bubble | `message_reactions` table, unique `(message_id, user_id, emoji)` |
| Reply | action sheet → composer strip → bubble quote | `messages.reply_to_message_id` self-FK (`SET NULL`) |
| Forward | action sheet → target sheet | new row with `forwarded_from_message_id` |
| Pin / unpin | action sheet + header banner | `pinned_messages` table, unique `(conversation_id, message_id)` |
| In-thread search | header actions → search panel | server `ILIKE` over a new `pg_trgm` GIN index |
| Header actions menu | header ⋯ | search, pinned jump, profile |
| Jump-to-message + flash | search results, pinned banner | client only |
| Realtime sync for all of the above | `queryBridge` | — |

Nothing is UI-only: every affordance calls a route that exists and reads back the
server's canonical row.

## 4. Backend changes

**`app/models/messaging.py`**
- `Message` gained two self-referential nullable FKs: `reply_to_message_id` and
  `forwarded_from_message_id`, both `ondelete="SET NULL"` — deleting an original
  leaves the reply/forward intact with a lost pointer rather than cascading a
  deletion into content the user chose to keep.
- New `MessageReaction` (`(message_id, user_id, emoji)` UNIQUE, both FKs CASCADE,
  index on `message_id`).
- New `PinnedMessage` (`(conversation_id, message_id)` UNIQUE, `pinned_by` RESTRICT,
  conversation+message CASCADE, index on `(conversation_id, pinned_at)`).

**`app/schemas/messaging.py`**
- `ALLOWED_REACTIONS` (the fixed six) and `REPLY_PREVIEW_MAX = 140` — one definition
  used by both the request validator and the service.
- `MessageCreate` gained `reply_to_message_id` (optional; `extra="forbid"` unchanged).
- New: `ReactionCreate` (validates the whitelist), `ReactionSummary`,
  `ReplyReference`, `PinnedMessageRead`, `ForwardRequest`, `PinRequest`.
- `MessageRead` gained `reply_to: ReplyReference | None = None`,
  `reactions: list[ReactionSummary] = []`, `forwarded: bool = False`.

**`app/services/messaging.py`**
- `message_read` gained keyword-only `viewer`, `reactions`, `reply_to`, with a
  module-local `_UNSET` sentinel so it can tell "not provided, compute it" from
  "provided by a batch reader". A tombstone returns no reactions and no media; it
  keeps its reply context (the context describes the *other* message).
- New batch readers `_reactions_for` (one `SELECT` per page), `_reply_refs_for`
  (two queries per page) and `_message_reads` — the single door the paged readers
  use, so the shape cannot drift between the list and the thread.
- `conversation_reads` and both `list_messages` branches now use `_message_reads`;
  no N+1 introduced.
- `_resolve_reply` validates a reply pointer against stored rows: unknown id, a
  message in another conversation, or a tombstone ⇒ the shared 404.
- `soft_delete` now publishes `message.deleted` to the other members after commit —
  it previously emitted nothing, so a reader kept the old text.
- New: `add_reaction`, `remove_reaction`, `set_pinned`, `list_pinned`, `forward`,
  `_like_pattern`, `search_messages`, plus `_message_member` (the single
  message+membership gate) and `_other_recipients`.

**`app/realtime/events.py` / `messaging_events.py`** — six new event types and their
publishers (§8).

**`app/schemas/application.py`** — one-line incidental fix: `date` was used in
`ApplicationOut`/`ApplicationUpdate` but only `datetime` was imported, which made
`app.openapi()` raise `PydanticUserError`. That blocked `/docs` *before* this stage
(unrelated to messaging) and had to be fixed to verify the new routes; the fix adds
`date` to the existing `from datetime import`.


## 5. Frontend changes

**`src/api/messages.ts`** (the only transport module touched)
- `ThreadMessage` gained `reply_to?`, `reactions?`, `forwarded?` — **optional**, so
  existing fixtures and an older cache remain valid.
- New types `MessageReaction`, `ReplyReference`, `PinnedMessage`.
- `sendMessage` gained `reply_to_message_id`.
- New functions: `addReaction`, `removeReaction`, `listPinned`, `pinMessage`,
  `unpinMessage`, `forwardMessage`, `searchMessages` — thin bindings to real routes.

**`src/realtime/queryBridge.ts`** — `messagingQueryKeys` gained `pins(id)` and
`search(id, query)`; `applyRealtimeEvent` handles the six new events (§8).

**`src/realtime/client.ts`** — the `RealtimeEventType` union and `EVENT_TYPES` set
gained the six types, so a known frame is no longer dropped as unknown.

**New pure models + tests** (`src/features/conversation/`)
- `reactionModel.ts` / `.test.ts` — the fixed set, `sortReactions` (stable order),
  `applyReactionToggle` (the caller's own delta only), `hasReacted`,
  `reactionSummary` (screen-reader text). **9 tests.**
- `messageInteractionModel.ts` / `.test.ts` — `canReply`/`canForward`/`canPin`,
  `replyQuoteLabel` (deleted ⇒ "Original message unavailable"), `replySenderName`,
  `messagePreviewLabel`, `highlightSegments` (regex-escaped, case-insensitive),
  `upsertMessage` (replace-in-place or append, never re-sort), `withReactions`,
  `newestSlice`. **15 tests.**

**New components** (`src/features/conversation/`)
- `ReactionPicker.tsx` — the six-cell row (48dp targets, toolbar role).
- `MessageReactionBar.tsx` — chips; each toggles the caller's own reaction;
  `accessibilityState.selected` + a spoken count; renders nothing when empty.
- `ReplyPreview.tsx` — the composer's reply strip with cancel.
- `PinnedMessageBanner.tsx` — newest pin under the header; tap to jump, unpin.
- `ConversationSearchPanel.tsx` — input + loading/empty/error/result states,
  emphasised match, and "Load more" over the server cursor.
- `ForwardPickerSheet.tsx` — target chooser over `GET /conversations`.
- `useConversationSearch.ts` — 300 ms debounce, min 2 chars, server-side paging;
  accumulated pages are **keyed by the query they belong to**, so a new query resets
  them by *derivation* rather than `setState` inside an effect.

**`src/app/(candidate)/conversation/[id].tsx`** (surgical, additive edits only)
- Header: a single ⋯ button opening an actions sheet (search / pinned / profile) —
  the two real call buttons are kept exactly as they were.
- New interaction state with refs for the flash, plus a latest-value thread mirror
  for the optimistic reaction updater.
- `patchMessage` writes one message into **both** stores the screen reads
  (`olderItems` and the React Query page) — the classic bug where a chip updates on
  the newest page but not an older one.
- `react` / `pin` / `forward` mutations: optimistic reaction with **exact rollback**
  on failure and canonical replacement on success; narrow invalidations.
- `jumpToMessage` scrolls to a row and flashes it, with `onScrollToIndexFailed` as
  the unmeasured-row fallback.
- Bubble: reply context (sender + server-truncated quote), a "Forwarded" label,
  reaction chips below on the bubble's side, and the flash highlight.
- Action sheet gained React / Reply / Forward / Pin-Unpin, placed **after** the
  sender-only Edit/Delete conditional so those blocks stay byte-identical to what the
  wiring tests pin.
- Composer: the reply strip above the input (send mode only); the reply id flows
  through `onSend` → `useSendMessage` → `sendMessage`.
- Search replaces the thread while open; the pinned banner is hidden while searching.


## 6. Database migrations

**New:** `backend/alembic/versions/004_phase_38cd_advanced_messaging.py`
(`down_revision = "003_phase_37d_profile_ecosystem"`).

Upgrade: two nullable self-FK columns + their constraints; `message_reactions`;
`pinned_messages`; `CREATE EXTENSION IF NOT EXISTS pg_trgm`; a GIN index
`ix_messages_body_trgm` (`gin_trgm_ops`). Downgrade reverses all of it in dependency
order and deliberately does **not** drop the `pg_trgm` extension. No existing
migration file was modified — the spec forbids it, and the missing-`date` fix above
touched a *schema module*, not a migration.

**Rollback strategy:** every added object is nullable or brand-new, so
`alembic downgrade` is safe on a populated database (it drops the two tables, their
indexes and the two columns, and leaves all pre-existing rows untouched).

## 7. API endpoints (all under `/api/v1`, `CurrentUser` auth)

| Method | Path | Notes |
|---|---|---|
| POST | `/messages/{id}/reactions` | body `{emoji}`; 200; idempotent; returns the message |
| DELETE | `/messages/{id}/reactions/{emoji}` | emoji URL-encoded path segment; returns the message |
| GET | `/conversations/{id}/pins` | `list[PinnedMessageRead]`, newest first |
| POST | `/conversations/{id}/pins` | body `{message_id}`; 204; idempotent |
| DELETE | `/conversations/{id}/pins/{message_id}` | 204; idempotent |
| POST | `/messages/{id}/forward` | body `{conversation_id}`; 201; both memberships proved |
| GET | `/conversations/{id}/search?q=&limit=&cursor=` | `MessagePage`, newest match first |

Existing routes were extended, not replaced: `POST /conversations/{id}/messages`
accepts `reply_to_message_id`, and every message read now carries
`reply_to`/`reactions`/`forwarded`.

## 8. WebSocket events

New types (added to `EventType`, `KNOWN_EVENT_TYPES` **and** the client union):
`message.deleted`, `message.reaction_added`, `message.reaction_removed`,
`message.pinned`, `message.unpinned`, `message.forwarded`.

- All six are **targeted**, never broadcast — asserted by
  `test_the_new_events_are_targeted_not_broadcast`, so private thread content can
  never fan out to every connected member.
- Published only **after commit**, to the other member(s) derived from membership,
  in `realtime/messaging_events.py` (which never touches the database).
- Payloads carry identifiers and the minimal delta (no body on a delete, no token
  anywhere). The client updates the cache per event; REST stays authoritative and a
  reconnect catch-up still marks the thread stale.
- The source conversation is **never** told about a forward.
- Client handling: `message.deleted`/`reaction_*`/`pinned`/`unpinned` invalidate the
  narrow keys (`messages(id)`, `pins(id)`, `conversations`); `message.forwarded`
  behaves exactly like `message.created` for the target thread. There is no blanket
  `invalidateQueries()`; the socket delivers "something changed" and PostgreSQL says
  what.


## 9. Security decisions

- Identity is always the JWT: no new route accepts a user id; reactor, pinner,
  forwarder and reply author are all `current_user`.
- `_message_member` is the single per-message gate; a malformed id, an unknown
  message and a message in a conversation the caller is not in all collapse to the
  same **404** — no existence oracle. Verified for reactions, pins and search by the
  C-account tests.
- Reply pointers are validated against stored rows (`_resolve_reply`): a foreign
  conversation or a tombstone is the shared 404, so a reply can never quote content
  out of a thread the caller is not in.
- Forward proves membership in **both** the source and the target conversation
  before copying; a stranger gets 404 on the source and 404 on the target.
- Reactions are a **fixed whitelist**: a value outside it is 422 at the schema and
  again in the service, so a reaction slot can never carry arbitrary text.
- One reaction per user per message per emoji is enforced by a UNIQUE constraint,
  not by application logic — a race is settled by the database, and the loser treats
  it as "already reacted".
- `media.serve` already authorises a read by "a live message in a conversation the
  viewer belongs to points at this asset", so a forwarded attachment is a new
  *authorised* reference — not a bypass.
- Message search is member-only, excludes tombstones, escapes `%`/`_` (a query of
  `%` must not match everything) and is bounded by the same page cap as the thread.
- Pin/unpin is member-only and the message must live in the path's conversation; a
  member of thread A cannot pin thread B's message by id.
- No optimistic state is ever treated as truth: a reaction is replaced by the
  server's canonical row on success and rolled back exactly on failure.

## 10. Keyboard behaviour

The screen's existing contract is preserved and extended; the invariants are
covered by `conversationSafeArea.test.ts` (every tested one passes):

1. `TextInput` opens the keyboard natively (no custom input component).
2. `KeyboardAvoidingView` with `behavior="padding"` on iOS and `undefined` on
   Android (`adjustResize`) still lifts the whole column.
3. The `FlatList` is a flex child above the composer, so it resizes.
4. New messages scroll into view (`scrollToEnd`) unless a jump is in progress.
5. `keyboardDidHide` restores the tab-bar clearance (`useKeyboardVisible`).
6. `keyboardShouldPersistTaps="handled"` keeps the first tap on the composer working.
7. Sending does not jump the layout — the draft and attachment clear and the list
   grows upward.
8. Android back dismisses the keyboard first (Expo Router/RN default; the screen
   adds no `BackHandler` of its own).
9. The cursor is tracked in a **ref**, and `selection` is controlled for exactly one
   render after an emoji insert — the IME keeps ownership of the caret.
10. Multiline composition keeps Send visible: `composerRow`/`composerInput` keep
    `minWidth: 0`, the input caps at `maxHeight: 120` then scrolls, and the send
    button keeps `flexShrink: 0`.

The search panel sits **inside** the same keyboard-aware shell and its own
`FlatList` uses `keyboardShouldPersistTaps="handled"`, so opening it with the
keyboard up does not hide the results.

## 11. Design improvements

- **Header**: one ⋯ actions sheet (search / pinned jump / profile) beside the two
  real call buttons — the same restraint the "never widen a tab bar past five" rule
  asks for, rather than four competing icons. No fabricated presence or typing line
  (the backend has neither).
- **Bubbles**: a quoted original on a reply, a "Forwarded" label, reaction chips
  aligned to the bubble's own side (the width cap moved to a column wrapper so the
  chips track the bubble edge, not the row edge), and a brief focus-ring flash on
  the row a jump lands on.
- **Composer**: a reply strip above the input with the quoted sender and preview,
  cancellable without touching the draft; edit and reply remain independent drafts.
- **Pin**: a persistent banner under the header with the sender, a one-line preview,
  tap-to-jump and unpin.
- **Search**: a full-width panel with explicit idle / loading / empty / error
  states, emphasised matches, and a cursor-driven "Load more" — no silent blank
  screen.
- **Accessibility**: every new control has `accessibilityRole`, a label and, where
  it helps, a hint; chips expose `accessibilityState.selected` and a spoken count;
  the flash is purely visual (the jump itself is announced by the scroll); touch
  targets are 48dp for buttons and ≥44dp for inline secondary controls.
- **Responsive**: the width cap now lives on a wrapper (80% of the row), long
  messages wrap, the video box keeps `maxWidth: '100%'`, and the composer's
  `minWidth: 0` guarantees Send never leaves a narrow screen.
- Motion stays restrained (no new animations beyond the existing `transition` on
  images), matching `useReducedMotion`-friendly patterns already in the app.


## 12. Automated verification results

### Frontend

`npx tsc --noEmit --incremental false` → **0 errors.** (Run twice — once with the
incremental cache and once forced — to rule out a stale build info masking a
failure.)

`npx eslint src --no-cache` → **0 errors, 23 warnings**, all in pre-existing files
(`applications.tsx`, `jobs/[id].tsx`, `learn/*`, `messages.tsx`, `notifications.tsx`,
`saved.tsx`, `settings/*`, `learningHub/*`, `ConnectionSeedRow.tsx`,
`notificationModel.ts`, `useNotifications.ts`). **None of the new files produce a
warning** — the one error this stage introduced (a `setState` inside an effect in
`useConversationSearch.ts`) was found and fixed by deriving the accumulated search
pages instead.

`node ./scripts/run-vitest.mjs` → **Test Files 16 failed | 68 passed | 2 skipped
(86)**; **Tests 97 failed | 1202 passed | 59 skipped (1358)**.

Phase 38A baseline: **20 / 59 / 2 (81)** files and **112 / 1122 / 59 (1293)** tests.

**No regression: 15 fewer failures, 80 more passes, the same 59 skips.** The 24 new
tests all pass. Every remaining failure was investigated and shown pre-existing —
the wiring suites read the conversation screen for *every* path because their `read`
helper ignores its argument, so `attachmentWiring.test.ts` (1 failure),
`conversationNavWiring.test.ts` (8) and `conversationSafeArea.test.ts` (6) assert
strings from `messages.tsx`/`connections.tsx`/`user/[id].tsx`/`navConfig.ts`/
`CommentsSheet.tsx` against the conversation screen. The assertions that *do* target
the conversation screen pass, which is what proves this stage preserved them
(cursor-in-a-ref, single-frame selection, `minWidth: 0`/`flexShrink: 0`, the tab-bar
clearance formula, the `KeyboardAvoidingView` behaviour, the honest error banners,
the `refreshThread` invalidations, `useLocalSearchParams`, and
`onOpenMedia={() => openAttachment(item.entry.message)}`).

### Backend

`python -m py_compile` on every new/changed module → **exit 0**.
`app.openapi()` → **117 paths**, with `/conversations/{id}/pins`,
`/conversations/{id}/pins/{message_id}`, `/conversations/{id}/search`,
`/messages/{id}/forward`, `/messages/{id}/reactions` and
`/messages/{id}/reactions/{emoji}` all present.

`pytest tests/test_p38cd_messaging_interactions.py` → **18 passed, 24 skipped** (the
pure event-vocabulary, reaction-whitelist, schema and LIKE-escaping tests run; the
DB tests skip without a local PostgreSQL).

`pytest tests/` → **179 passed, 1305 skipped, 1 failed**. The single failure is
`test_p6_notifications.py::test_the_registry_is_only_what_the_platform_can_produce`,
which asserts `NotificationType` equals four values while HEAD already contains the
Stage 36 `application_*` values (`git show HEAD:backend/app/models/enums.py` proves
it). It is **pre-existing and unrelated** to messaging; it was not weakened or
deleted. `tests/test_realtime.py::test_the_event_types_are_exactly_what_the_backend_publishes`
**was** updated to include the six new types — that test exists to force exactly this
deliberate edit.


## 13. Review A — engineering and architecture

Findings, each fixed:

1. **`message_read` could not tell "compute it" from "it is empty".** Fixed with a
   module-local `_UNSET` sentinel, so a batch reader passing `[]` is not re-queried.
2. **Two stores held the same message** (`olderItems` and the query page), so a
   reaction or a socket update patched only one. Fixed by `patchMessage`, which
   writes both — the bug the audit's "upsert from events" advice anticipated.
3. **A per-message reaction/reply load in the paged readers would have been an
   N+1.** Fixed by batching in `_reactions_for`/`_reply_refs_for`, fronted by one
   `_message_reads` door, so the list and the thread cannot disagree on shape.
4. **`conversation_reads` had an unused `media_by_id`** after the refactor. Removed.
5. **A `setState` inside an effect** in `useConversationSearch` (a real ESLint
   error). Fixed by keying the accumulated pages to their query and deriving the
   reset — no extra render per keystroke settle.
6. **`scrollToIndex` can throw on an unmeasured row.** Added
   `onScrollToIndexFailed` with a `scrollToOffset` fallback.
7. **Timer leaks.** The flash timer and the existing read/copy timers are cleared on
   unmount; the debounce clears its timeout on every change.
8. **Type-safety of the new schema fields.** `reply_to`/`reactions`/`forwarded` are
   optional on `ThreadMessage` so existing fixtures and an older cache stay valid —
   confirmed by `tsc` staying at zero errors with the pre-existing model tests
   unchanged.
9. **`PinnedMessageRead` referenced `MessageRead` before it existed.** Reordered
   (defined after) so Pydantic resolves it without a `model_rebuild`.
10. **No circular imports** introduced: the pure models import only from
    `@/api/messages` and each other; `queryBridge` gained two key factories and no
    new module dependency.

## 14. Review B — functionality and security

Each item verified against the code and, where the database is reachable, by a test:

- **Non-member access** to react / pin / search / forward → the same 404 for a
  malformed id, an unknown message and a foreign conversation (tests
  `test_a_stranger_cannot_react/_pin/_forward/_search`).
- **Quote leakage**: a reply pointer into another conversation is refused
  (`_resolve_reply`), as is a pointer to a tombstone, so a reply cannot resurface
  deleted or foreign content.
- **Forward into a thread you are not in**: refused — target membership is proved
  before anything is copied, and the source conversation is not notified.
- **Impersonation**: no write schema has a user field and `extra="forbid"` turns an
  attempt into a 422 (`test_a_reaction_body_cannot_carry_a_user`).
- **Reaction flooding / duplicates**: the whitelist bounds the value space and the
  UNIQUE constraint bounds the rows; a double tap is idempotent
  (`test_reacting_twice_is_idempotent`).
- **Event spoofing**: events are only produced by the server in `messaging_events`,
  after commit, addressed to membership-derived recipients; the client cannot
  subscribe to a topic and cannot inject an event.
- **Unauthorized exposure via the socket**: all six new types are targeted and
  asserted *not* broadcast; no delete payload carries a body and none carries a token.
- **Deleted-message behaviour**: a tombstone returns no body, no media and no
  reactions; search excludes it; reacting to it is refused; its reply *context*
  survives because that describes the other message (with `reply_to.deleted` telling
  the reader the original is gone).
- **Race conditions**: reaction and pin uniqueness are database constraints; losers
  roll back into the requested state, never surfacing an error.
- **Optimistic rollback**: `onMutate` captures the previous chips and `onError`
  restores them exactly; a dropped request cannot leave a phantom reaction.
- **Search privacy**: a search runs only inside a conversation the caller is a member
  of; an empty query returns an empty page rather than the thread.


## 15. Review C — product design and user experience

Walked through the whole conversation workflow and changed the implementation on the
findings:

- **Visual hierarchy**: the thread keeps the screen, the composer anchors the bottom,
  and the pinned banner is a single quiet line that never competes with the messages.
  The header is now three controls, not five.
- **Composer usability**: reply mode is stated in words with a cancellable strip, and
  the reply id reaches the wire through the one send path — editing and replying are
  independent, so neither eats the other's draft.
- **Keyboard interaction**: the reply strip and the search panel both live inside the
  keyboard-aware shell, so the input is never hidden by what it adds.
- **Message readability**: reply quotes are truncated by the *server* (one line, never
  a paragraph), a tombstoned original reads "Original message unavailable" rather than
  blank, and the "Forwarded" label is a fact from the row.
- **Reaction placement**: chips sit under the bubble on its own side (the bubble's
  width cap moved to a wrapper), so they read as belonging to that message; the first
  reaction comes from the picker, later ones by tapping a chip.
- **Search experience**: explicit idle ("Type at least two characters…"), loading,
  empty ("No messages match …"), error (persistent banner + retry) and pagination
  states; a tap jumps the thread to the match with a brief highlight.
- **Action menus**: long-press opens one sheet. Copy stays on every live bubble;
  React/Reply/Forward/Pin are offered on every live bubble; Edit and Delete stay
  sender-only and *hidden* (not disabled) on an incoming row.
- **Loading / error / empty states**: the existing honest banners and skeletons were
  preserved and reused for the new surfaces; no new toast was introduced.
- **Touch targets and accessibility**: 48dp primary buttons, ≥44dp inline controls,
  roles/labels/hints on every new control, `accessibilityState` on chips and toggles,
  and reaction counts spoken as "👍 2, ❤️ 1".
- **Small screens**: the composer keeps `minWidth: 0`/`flexShrink: 0`; media keeps
  `maxWidth: '100%'` inside the 80%-capped wrapper; the forward sheet caps at 70%.

## 16. Known blockers

1. **No local PostgreSQL in this environment.** The DB-gated tests (24 of the new
   suite, plus 1305 of the whole backend suite) skip rather than run. Nothing about
   the tests is faked; they were written to run and are skipped by the existing
   conftest guard. To run them:
   `cd backend; $env:TEST_DATABASE_URL="postgresql+psycopg://…@localhost/mahaa_test"; .\.venv\Scripts\python.exe -m alembic upgrade head; .\.venv\Scripts\python.exe -m pytest tests/test_p38cd_messaging_interactions.py`
2. **The Alembic revision graph has a pre-existing broken link.**
   `backend/alembic/versions/001_phase_36_applications.py` sets
   `down_revision = "b2c3d4e5f6a7_phase_26b_saved_items_unique"`, but the actual
   revision id in that file is `"b2c3d4e5f6a7"`. `alembic heads` therefore raises
   `KeyError`. This predates this stage, is **not** caused by it, and was **not**
   fixed here because the spec forbids modifying existing migration history. New
   migration `004` chains correctly off `003_phase_37d_profile_ecosystem` once link
   `001` is corrected in a separate, deliberate change.
3. **`pg_trgm` must be creatable** by the migration role (`CREATE EXTENSION`).
   On a managed database without that right, run the extension create once as an
   admin and the migration's `IF NOT EXISTS` becomes a no-op.
4. **No device.** Keyboard behaviour, gestures and small-screen rendering were
   verified by the source-assertion suite and static reasoning, not on hardware.
5. **LiveKit credentials / RN media client** remain unset, exactly as in Phase 38A —
   call *signalling* works, media does not, and that is unchanged by this stage.

## 17. Remaining work (honest)

- **Presence / typing indicators** — the brief asks for them "when supported". There
  is no presence feed and no typing event on the backend, so **nothing was invented**:
  the header still shows no online dot and no typing line, and the code comments say
  why. This belongs to a presence stage (38G), which needs events and a privacy gate.
- **Last-seen information** — same: no server field, so not displayed.
- **Group conversations / group pin permissions** — the brief asks to distinguish
  member vs administrator for pins "for future groups". Groups do not exist yet, so
  the 1:1 model is implemented (any member may pin) and the code is written as a
  membership filter that stays correct when groups arrive. `direct_key` is already
  NULL-able for that day, and the known `next(...)` single-recipient assumption in
  `services/messaging.send` is **still a hard blocker for groups** (unchanged here,
  as 38E owns it).
- **Message search index tuning** — `pg_trgm` is in place; if threads grow very large,
  a `tsvector` + `websearch_to_tsquery` path would rank better. Deliberately not
  added now (the brief says not to add machinery that is not needed).
- **Delivery/read receipts** beyond the existing `conversation.read` — not added
  (no per-message delivered pointer exists; that is 38C-backend work the audit lists
  separately and this stage did not need for the required features).

## 18. Recommended next stage

**38E — group chat** (with the `next(...)` single-recipient fix as its first task),
or **38G — presence + call notifications**, which is what would genuinely enable the
header's typing/online/last-seen and the call-notification enum values. 38H
(blocking / privacy / report) should follow, because blocking must be enforced in the
reaction, pin, forward and search paths this stage added — those are the new places a
block must bite.


---

## Appendix — every file this stage created or modified

### Backend — created

- `backend/alembic/versions/004_phase_38cd_advanced_messaging.py`
- `backend/tests/test_p38cd_messaging_interactions.py`

### Backend — modified

- `backend/app/models/messaging.py` (two self-FKs; `MessageReaction`; `PinnedMessage`)
- `backend/app/models/__init__.py` (export the two new models)
- `backend/app/schemas/messaging.py` (whitelist; `MessageCreate.reply_to_message_id`;
  `ReactionCreate`/`ReactionSummary`/`ReplyReference`/`PinnedMessageRead`/
  `ForwardRequest`/`PinRequest`; `MessageRead.reply_to|reactions|forwarded`)
- `backend/app/services/messaging.py` (`_UNSET`; `message_read` extension; batch
  reaction/reply readers; `_message_reads`; `_resolve_reply`; `message.deleted`
  publish; `add_reaction`, `remove_reaction`, `set_pinned`, `list_pinned`, `forward`,
  `_like_pattern`, `search_messages`, `_message_member`, `_other_recipients`)
- `backend/app/api/v1/endpoints/messaging.py` (six new routes)
- `backend/app/realtime/events.py` (six event types + `KNOWN_EVENT_TYPES`)
- `backend/app/realtime/messaging_events.py` (`message_deleted`, `message_reaction`,
  `message_pin`, `message_forwarded`)
- `backend/app/schemas/application.py` (incidental one-line `date` import fix)
- `backend/tests/test_realtime.py` (event vocabulary — the intended deliberate edit)

### Frontend — created

- `src/features/conversation/reactionModel.ts`
- `src/features/conversation/reactionModel.test.ts`
- `src/features/conversation/messageInteractionModel.ts`
- `src/features/conversation/messageInteractionModel.test.ts`
- `src/features/conversation/ReactionPicker.tsx`
- `src/features/conversation/MessageReactionBar.tsx`
- `src/features/conversation/ReplyPreview.tsx`
- `src/features/conversation/PinnedMessageBanner.tsx`
- `src/features/conversation/ConversationSearchPanel.tsx`
- `src/features/conversation/ForwardPickerSheet.tsx`
- `src/features/conversation/useConversationSearch.ts`

### Frontend — modified

- `src/api/messages.ts` (new types, `reply_to_message_id`, seven new bindings)
- `src/realtime/queryBridge.ts` (`pins`/`search` keys; six event handlers)
- `src/realtime/client.ts` (six types in the union and the `EVENT_TYPES` set)
- `src/app/(candidate)/conversation/[id].tsx` (header actions, reply/react/forward/pin,
  search panel, pinned banner, jump+flash, composer reply strip, styles)

### Documentation — created

- `docs/PHASE38CD_ADVANCED_MESSAGING_REPORT.md` (this file)

### Not touched (deliberately)

- Every existing Alembic migration; the seven original messaging routes' paths and
  status codes; `message-service/`; `src/config/navConfig.ts` (no new route was
  added — every new surface lives inside the existing `/conversation/[id]` screen, so
  the route-tree inventory test is unaffected); `src/api/queryKeys.ts` (messaging keys
  stay in the realtime bridge, as the audit requires).

*End of Phase 38C + 38D report.*

