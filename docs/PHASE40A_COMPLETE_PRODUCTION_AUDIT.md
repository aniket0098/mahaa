# Phase 40A - Complete Production Audit

## Repository health baseline

- Frontend: Expo SDK 57, React Native, Expo Router, React Query and TypeScript.
- Main backend: FastAPI, SQLAlchemy, Alembic and PostgreSQL.
- Microservices: `message-service/` and `services/learn-service/`.
- Realtime: backend WebSocket hub with optional Redis fan-out.
- Mobile and main backend use the centralized API client and shared JWT issuer/audience.

## Preserved work

Phases 34-39 were preserved, including applications, profile ecosystem,
messaging, stories, feed, people discovery and role navigation.

## P0 findings

- The main Alembic graph referenced the full filename instead of revision ID
  `b2c3d4e5f6a7`; `alembic heads/history` failed. Corrected the
  `down_revision` in `001_phase_36_applications.py`.
- Platform story creation was restricted to authorized `ADMIN` and `COLLEGE`
  roles at route and service layers.
- A test file under `src/app` could enter the Expo Router module graph and pull
  Vite/Vitest code into Android export. It was moved outside `src/app`.

## P1 findings

- Story creator hooks ran conditionally after an authorization return.
  Hooks now execute in stable order and authorization renders an `StageScreen`.
- Home feed status incorrectly depended on profile state.
- Story tray/API failures could masquerade as empty or missing stories.
- Story image retry did not clear the failure state.
- Android Back did not close the story-viewer modal before the viewer.
- Several source-level test readers resolved wrong files.
- Video post Connect targeting excluded real other users.

## P2 findings

- 23 npm audit findings remain in the dependency graph.
- PostgreSQL was unavailable, so migration upgrade/current and database tests
  could not execute.
- Docker was unavailable locally.
- Backend Ruff still reports some pre-existing style findings and broad-exception
  warnings outside the files repaired in this phase.
- Backend targeted pytest is database-gated and skipped in this environment.

## P3 findings

- Some lint-only unused values and BOM characters existed; they were cleaned.
- The static app config contained an unsupported `newArchEnabled` field and
  `windowSoftInputMode` placement. They were removed or handled dynamically.
- Local/LAN URLs remain intentional in the environment template and are disabled
  or replaced in EAS production profiles.

## API and architecture

- Every live frontend feature is expected to use `src/api/*` and the centralized
  `apiClient`; no direct feature-layer HTTP transport was introduced.
- Candidate, employer and college routes remain separate.
- Story management now uses owner-only REST routes for archive, restore and
  viewer inventory.
- Post, comment and like flows remain server-authoritative.

## Database

- Alembic now resolves two valid heads:
  - `006_phase_38g_call_notifications`
  - `p27_lectures_social_uploads`
- `alembic current` could not connect because the local PostgreSQL credentials
  were unavailable.
- Upgrade, downgrade and disposable-database verification remain blocked.

## Build and deployment

- Expo Doctor: 21/21 checks passed after compatibility fixes.
- Android export: passed, exported Hermes bundle to `dist/`.
- No APK/AAB binary build was claimed.
- Docker CLI unavailable, so Docker image builds were not executed.
- Render, Neon and EAS secrets remain dashboard-managed, not committed.

## Verification

- Strict TypeScript: passed.
- Frontend ESLint: passed with no reported warnings in the final run.
- Frontend tests: 85 files passed, 1333 tests passed, 59 skipped.
- Python compileall: passed across main backend, message service and learn
  service.
- Targeted backend pytest: 154 skipped because database infrastructure was
  unavailable.
- Migration heads/history: passed after graph repair.

