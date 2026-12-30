# Phase 38EG - Combined Verification Report

## 1. Initial repository findings
Stages 38E and 38G had partial implementations in the dirty working tree:
- Group backend and routes existed.
- 38G delivery, typing, presence and privacy primitives existed.
- Frontend listeners existed but were not fully integrated.
- Group add-member UI was absent.
- Call notifications were not durable.
- Migration graph was broken before this work.

## 2. Baseline
Starting full mobile suite:
- 97 failed
- 1219 passed
- 59 skipped

Starting targeted group suite:
- 17 passed
- 25 database-gated skipped

Starting targeted frontend suite:
- 45 passed

## 3. Existing implementations preserved
Direct messaging, 38CD advanced messaging, centralized API client, realtime transport, calls, notifications and role trees were not rewritten.

## 4. Implemented
- Group add-member UI with accepted-connections search and selection.
- Explicit role-changed, member-left and ownership-transferred realtime events.
- Direct-conversation-only call enforcement.
- Communication privacy fields in API and settings.
- Frontend typing, presence, delivered acknowledgement and status rendering.
- Durable incoming/missed call notifications and deep links.

## 5. Verification commands

| Command | Result |
|---|---|
| `npx tsc --noEmit --incremental false` | Passed |
| `npx eslint src --no-cache` | 0 errors, 24 warnings |
| Focused frontend Vitest | 96 passed |
| Backend compileall | Passed |
| Targeted backend pytest | 20 passed, 121 skipped |
| Full mobile Vitest | 97 failed, 1219 passed, 59 skipped |

The full mobile suite has the same 97-failure/1219-pass count as the starting snapshot, with no evidence that Stage 38EG introduced a new full-suite failure.

## 6. Three independent reviews
### Review A - Engineering and architecture
- Completed the existing architecture rather than adding new transport layers.
- Fixed semantic group realtime events.
- Preserved direct-message behavior.

### Review B - Security and functionality
- Server remains authoritative for roles and membership.
- Privacy settings are enforced server-side.
- Calls are restricted to direct conversations.
- Call notifications avoid credentials and private profile fields.

### Review C - Product and UX
- Added real add-member interactions and existing persistent error patterns.
- Wired typing, presence and delivery to server-backed state.
- No hardware behavior is claimed as manually verified.

## 7. Database
PostgreSQL was unavailable.
- Migration `005` was not modified.
- Migration `006` was created for call notification constraint widening.
- No migration execution or database schema verification is claimed.

## 8. Migration blocker
`alembic heads/current` reports that `001_phase_36_applications.py` references missing revision `b2c3d4e5f6a7_phase_26b_saved_items_unique`. The historical migration was not modified.

## 9. Remaining tasks
- Run migrated PostgreSQL-backed Stage 38E/38G tests.
- Resolve the Alembic graph separately.
- Execute migration `006` only after the migration graph is healthy.
- Add real device E2E verification for group creation, role changes, typing and call notification deep links.

## 10. Modified areas
- Backend messaging, profile, calls and realtime modules
- Frontend conversation, group and settings screens
- Frontend notification deep-link handling
- Privacy type and draft contracts
- Notification migration and tests
