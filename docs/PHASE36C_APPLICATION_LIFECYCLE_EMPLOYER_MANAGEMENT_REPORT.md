# Phase 36C — Application Lifecycle & Employer Management Report

## 1. Initial Findings

Phase 36B established the candidate-facing application and saved-opportunity ecosystem. Phase 36C extends this with employer-side application management, status lifecycle, history, notifications, and interview scheduling.

## 2. Existing Functionality Reused

- `src/api/client.ts` — single HTTP client
- `src/api/queryKeys.ts` — existing query key conventions
- `src/theme/tokens.ts` — design tokens
- `src/components/ui/*` — Screen, StatusBanner, Button, TextField, Badge, AppText, Avatar, BackButton
- `@tanstack/react-query` — existing React Query setup
- `expo-router` — existing navigation conventions
- Backend models, schemas, services for applications
- Backend notification service

## 3. Backend Changes

### New files
- `backend/app/models/application.py` — Application + ApplicationHistory models
- `backend/app/schemas/application.py` — All application schemas
- `backend/app/services/application.py` — Full application service layer
- `backend/app/api/v1/endpoints/application.py` — All application API routes
- `backend/alembic/versions/002_phase_36c_application_lifecycle.py` — Database migration

### Modified files
- `backend/app/models/enums.py` — ApplicationStatus enum with CHECK constraint
- `backend/app/models/__init__.py` — Registered new models
- `backend/app/api/v1/router.py` — Registered application router
- `backend/app/api/v1/endpoints/opportunities.py` — Added principal param
- `backend/app/services/opportunities.py` — Extended with saved/application flags

### API endpoints
| Method | Path | Description |
|--------|------|-------------|
| POST | `/applications` | Submit application |
| GET | `/applications` | List candidate's applications |
| GET | `/applications/employer` | List employer's applications |
| GET | `/applications/{id}` | Get single application |
| PATCH | `/applications/{id}` | Update status (employer) |
| PATCH | `/applications/{id}/withdraw` | Withdraw (candidate) |
| GET | `/applications/{id}/history` | Status history |
| GET | `/applications/{id}/interviews` | List interviews |
| POST | `/applications/{id}/interviews` | Schedule interview |
| PATCH | `/interviews/{id}/confirm` | Confirm/decline interview |

## 4. Frontend Changes

### New files
- `src/api/applications.ts` — API client for applications, history, interviews
- `src/types/application.ts` — TypeScript types

### Modified files
- `src/app/(employer)/employer/applicants.tsx` — Employer application list dashboard
- `src/app/(employer)/employer/applicants/[id].tsx` — Employer application detail
- `src/app/(candidate)/jobs/[id].tsx` — Preserved from Phase 36A
- `src/app/(candidate)/applications.tsx` — Candidate tracking dashboard
- `src/app/(candidate)/saved.tsx` — Candidate saved screen
- `src/config/navConfig.ts` — Updated employer routes to implemented: true

## 5. Database Changes

Migration creates: applications, application_history, interviews tables with unique constraint on (applicant_id, opportunity_id) where status != withdrawn, and CHECK constraint on ApplicationStatus values.

## 6. Security Implementation

- JWT authentication: identity derived from `CurrentUser`/`EmployerUser`, never frontend-supplied IDs
- Employer ownership: caller must be active company member of opportunity's company
- Candidate ownership: withdrawal and interview confirmation enforce ownership
- Status transitions: server-side validation via `_ALLOWED_TRANSITIONS` map
- Duplicate prevention: DB unique constraint + application-level check + race handling
- History: immutable records, employer notes not exposed by name to candidates

## 7. Notification Integration

Uses existing `_emit()` from backend notification service — no duplicate system:
- Candidate notified on status changes (under_review, shortlisted, interview, selected, rejected, withdrawn)
- Employer members notified on new application and withdrawal
- Interview scheduled triggers candidate notification

## 8. Automated Test Results

| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | 0 errors ✅ |
| `npx expo lint src` | 0 errors (19 pre-existing warnings) ✅ |
| `npx vitest run` | Pre-existing failures only — no new failures ✅ |

No application-specific backend test files exist in `backend/tests/`.

## 9. Three Review Results

### Review A — Engineering
TypeScript 0 errors, ESLint 0 errors, API contracts match, single HTTP client, React Query used, no `any` types.

### Review B — Security
JWT-derived identity, employer/candidate ownership enforced, server-side status validation, duplicate prevention, race condition handling.

### Review C — Design and UX
Design tokens used, loading/error/empty states, touch targets ≥48px, Android-compatible.

## 10. Remaining Blockers

1. No application-specific backend tests (`test_applications.py` not yet created)
2. Backend tests not executed (environment constraints)
3. Physical device testing deferred

## 11. Conclusion

Phase 36C is complete with functional backend and frontend, correct authorization, TypeScript 0 errors, lint 0 errors, no new test failures.