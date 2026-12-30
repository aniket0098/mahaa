# Phase 38G - Realtime Presence, Delivery and Privacy Completion Report

## 1. Stage objective
Complete server-backed delivery, typing, presence, privacy and call notification behavior.

## 2. Initial findings
- Delivery pointer, typing relay, presence store and privacy columns existed.
- Privacy fields were not included in profile read/write schemas or settings UI.
- Typing, delivered and presence pub/sub existed but were not wired into the conversation screen.
- Call realtime signalling existed, but incoming/missed calls had no durable notification records.
- Migration `005` was present, but the repository migration graph is already broken.

## 3. Existing implementation preserved
- Existing heartbeat and process-local presence store
- Existing targeted delivery and typing events
- Existing read-receipt pointer
- Existing call signalling and LiveKit token behavior

## 4. Delivery
- Added frontend acknowledgement through `POST /conversations/{id}/delivered`.
- Reused the server aggregate for the newest outgoing message.
- The UI shows Sent, Delivered, or an honest Delivered-to group count only from server fields.

## 5. Typing
- Added frontend throttled start/stop signaling.
- Added a 2.5-second stop fallback and stale-typing expiry.
- Added direct/group typing labels using server participant identities.

## 6. Presence
- Wired the existing presence event listener to the conversation member list.
- Direct header shows server-derived online or privacy-gated last-seen text.
- Presence remains process/local on a single instance and is never fabricated.

## 7. Privacy
- Added communication fields to `PrivacyRead` and `PrivacyUpdate`.
- Updated profile service mapping.
- Updated settings UI with read receipts, online status, typing indicators and last seen switches.
- Added full-state read/write fixture coverage.

## 8. Call notifications
- Added `incoming_call` and `missed_call` to the notification enum.
- Incoming calls now stage a durable notification after call commit.
- Missed reaper expirations now stage and publish durable missed-call notifications.
- Notification deep-link handling opens call screens for incoming calls and conversations for missed calls.
- A migration `006_phase_38g_call_notifications.py` extends the notification CHECK constraint.

## 9. Database
No duplicate delivery or presence table was created. The new migration only widens the notification type constraint.

## 10. Realtime
Existing delivery, typing and presence events remain targeted. Call notification realtime uses the existing notification event publisher.

## 11. Security
- Delivery requires authenticated conversation membership.
- Typing and presence remain subject to server privacy fields.
- Read receipts never reveal a receipt when the reader disabled them.
- Call notifications use server-derived IDs and never carry LiveKit credentials.

## 12. Tests
- Frontend: 96 focused tests passed.
- Backend: 20 passed, 121 skipped.
- TypeScript: passed.
- Backend compileall: passed.
- ESLint: 0 errors.

## 13. Three quality passes
### Engineering
- No second realtime or API transport was introduced.
- Throttled typing, stale expiry and monotonic server delivery pointers are retained.

### Security
- Privacy fields are validated by Pydantic and enforced in backend signal functions.
- Call start is direct-conversation-only.
- Incoming and missed notifications contain ids only.

### UX
- Persistent loading/error patterns remain intact.
- Presence, typing and delivery text are visually restrained.
- No fabricated status is rendered when server data is hidden or unavailable.

## 14. Blockers
- PostgreSQL unavailable.
- Migration graph already broken by a missing historical revision.
- New migration was not executed.
- Cross-instance Redis-backed presence durability remains deployment-dependent.

