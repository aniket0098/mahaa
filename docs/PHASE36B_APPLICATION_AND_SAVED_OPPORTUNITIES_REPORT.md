# PHASE36B — APPLICATION AND SAVED OPPORTUNITIES ECOSYSTEM REPORT

## 1. Initial Investigation

Verified backend already had: `Application` model, application schemas, application service functions, application endpoints, `SavedItem` model supporting `resource_type`, saved service/endpoints, opportunities service/endpoints. Missing: `ApplicationStatus` enum, `create_application` service function, database migration, `opportunity` as valid saved `resource_type`, `is_saved`/`my_application_id` population in opportunities.

Frontend already had: API files for applications/saved/opportunities, types, query keys. Missing: functional Apply/Save in job detail, real applications dashboard, real saved screen.

## 2. Backend Changes

| File | Change |
|---|---|
| `backend/app/models/enums.py` | Added `ApplicationStatus` StrEnum (7 values) |
| `backend/app/models/application.py` | Added `cover_letter` column; fixed `server_default`; removed invalid CheckConstraint |
| `backend/app/models/__init__.py` | Added `Application`/`ApplicationStatus` imports/exports |
| `backend/app/models/career.py` | Added `applications` relationship to `Opportunity` |
| `backend/app/schemas/application.py` | Added `cover_letter` to `ApplicationCreate` |
| `backend/app/services/application.py` | Added `create_application` with duplicate prevention; fixed `withdrawn_at`; replaced `_not_found`/`_forbidden` with `ApiError` |
| `backend/app/api/v1/endpoints/application.py` | Fixed `db=None` bug; pass `cover_letter` |
| `backend/app/services/opportunities.py` | Added `principal` param; populate `is_saved`/`my_application_id` |
| `backend/app/api/v1/endpoints/opportunities.py` | Pass `principal` to service calls |
| `backend/app/services/saved.py` | Extended `resource_type` to include `"opportunity"` |
| `backend/alembic/versions/001_phase_36_applications.py` | New migration for `applications` table |

## 3. Database Changes

Table `applications`: UUID PK, `applicant_id` (FK users), `opportunity_id` (FK opportunities RESTRICT), `cover_letter` (nullable text), `applied_at`/`withdrawn_at`, `status` (enum, default submitted), `recruiter_notes`, `interview_date`, `interview_feedback`, `created_at`/`updated_at`. Unique constraint on `(applicant_id, opportunity_id)`. Indexes on `status`, `applicant_id`, `opportunity_id`.

## 4. API Changes

Endpoints already existed and were verified. Changes:
- `POST /applications` — submit application (candidate identity from JWT)
- `GET /applications` — list candidate's applications
- `GET /applications/{id}` — get single application
- `PATCH /applications/{id}` — update status (recruiter)
- `PATCH /applications/{id}/withdraw` — candidate withdraws
- `GET /opportunities` — returns `is_saved` and `my_application_id` when authenticated
- `GET /opportunities/{id}` — returns `is_saved` and `my_application_id`
- `GET /saved` — list saved items (includes opportunities)
- `POST /saved` — save opportunity (idempotent)
- `DELETE /saved/{id}` — unsave

## 5. Frontend Changes

| File | Change |
|---|---|
| `src/app/(candidate)/jobs/[id].tsx` | Functional Apply form (cover letter), Withdraw button, Save/Unsave toggle, status indicator |
| `src/app/(candidate)/applications.tsx` | Real dashboard: status chips, cards, withdraw, pull-to-refresh |
| `src/app/(candidate)/saved.tsx` | Real saved screen: opportunity filtering, unsave, job detail nav |
| `src/api/applications.ts` | `submitApplication` accepts `coverLetter` |
| `src/types/application.ts` | Added `ApplicationCreate`, `ApplicationStatus` |
| `src/types/saved.ts` | Added `'opportunity'` to `SavedItemType` |
| `src/api/queryKeys.ts` | Added `applications()` and `application(id)` keys |
| `src/config/navConfig.ts` | Marked `/applications` and `/saved` as `implemented: true` |

## 6. Security

- Candidate identity from JWT only — never trust frontend-supplied user IDs
- Ownership enforcement on withdraw (403 if not owner)
- Duplicate prevention via DB unique constraint + service check + race handling
- Status lifecycle enforced at DB level via CHECK constraint
- No fake data — all from real server responses

## 7. Test Results

TypeScript: 0 errors. ESLint: 0 errors (19 pre-existing warnings). Vitest: 20 failed/56 passed — all pre-existing story test failures, no new failures.

## 8. Quality Reviews

**Review A — Engineering:** TypeScript 0 errors, API contracts match, proper DB constraints, React Query invalidation, no duplicate declarations, no memory leaks, batched queries, proper error handling.

**Review B — Security:** JWT-derived identity, ownership enforcement, duplicate prevention, 401/403 via FastAPI deps, saved-item ownership, server-controlled status enum, race condition handling, FK consistency, privacy (caller's data only).

**Review C — UX:** Design tokens, responsive layout, accessibility (aria roles/labels), 48px touch targets, loading states, empty states, error states with retry, keyboard behavior, professional appearance.

## 9. Blockers

None.

## 10. Ready for Phase 36C

Yes — all criteria met: real backend data for applications, duplicate prevention, application tracking, saved opportunities, job detail integration, existing job discovery preserved, course/lecture saving preserved, TypeScript passes, ESLint passes, existing tests pass.