# Phase 41 — Authentication and Onboarding Recovery

**Date:** 2027-01-01  
**Scope:** MahaJob Expo mobile app and its existing FastAPI API. Source changes are local to this workspace; no commit, push, EAS build, or deployment was performed.

## 1. Original problems

- Returning users could see Basic profile instead of their role home.
- Onboarding could show no usable Continue path or strand users after a failed profile/workspace read.
- Login, signup, session restore, and route selection could disagree during startup or transient API failures.
- Admin accounts could be sent into employer screens backed by employer-only API routes.
- Registration was reported to sometimes fail with a network or generic server error.

## 2. Root causes

- A cold onboarding check treated “no answer yet” as “incomplete”, committing a redirect before the server replied. A failed onboarding-state read could also be treated as an incomplete wizard instead of a retryable service failure.
- A failed login attempt could supersede the in-flight startup session restore. Separately, a stale request using an older token could return a 401 in the interval after a new login succeeded but before its token was stored.
- Employer and college onboarding state did not consistently reflect actual company, institution, and program records. This could send an existing account back through a stage already completed in its workspace.
- Admin was accepted into the employer tree, while company screens call endpoints restricted to employer accounts.
- No signup route or payload mismatch was found: the mobile client matches the registered `POST /auth/signup` contract. Live `POST /auth/signup` returned HTTP 500 for fresh synthetic candidate registrations even though health and database readiness both returned 200. The unexpected-error response carried request ID `-`, and the exact server exception is still unknown.
- The backend reset its request-ID context before the outer unexpected-error handler ran. That made production errors impossible to correlate by the ID shown in the response; this has now been fixed locally.
- Candidate Basic profile and About You were both marked required, so the server sent returning candidates with empty profile fields back to onboarding. Both are now optional in the client and server step tables; candidate state is completed even when those fields are empty. Employer company and college institution/program gates are unchanged.
- The signup screen redirects any already-authenticated session through `/boot` before it can submit signup. Boot then followed the server's incomplete candidate state to Basic profile, which explains why reusing an account appeared to create an account and opened onboarding. Separately, the duplicate-email 409 has no field-level details, but the UI required an email field error before showing its duplicate-account message; it therefore fell back to the generic banner.

## 3. Repository findings

- The mobile app is Expo SDK 57 (`expo` `~57.0.34`) with routes under `src/app/`, API modules under `src/api/`, and one centralized HTTP client.
- The checked-out backend is under `backend/` (the attachment describes it as `apps/api`). Its v1 router already registers `/auth/signup`, `/auth/login`, `/auth/me`, `/onboarding/state`, `/profile/completeness`, companies, institutions, and programs.
- V1 auth issues access tokens only. There is no refresh-token endpoint or refresh-token response field, so expired access tokens must return to sign-in.
- EAS preview and production configuration point at `https://mahaa-backend-docker.onrender.com/api/v1`. Live checks returned 200 for `/api/v1/health` and `/api/v1/ready` (`database: ok`), but signup still fails.
- The requested `../../docs/MOBILE_RN_ARCHITECTURE.md` was not present at the resolved `C:\docs\MOBILE_RN_ARCHITECTURE.md` location in this checkout. Existing route and API structure was inspected before editing.

## 4. Backend changes

- `backend/app/services/completeness.py` can optionally count active company memberships, owned institutions, and programs. These workspace reads are requested for onboarding state only; ordinary profile completeness remains unchanged.
- `backend/app/services/onboarding.py` now derives employer company and college institution/program steps from those server records. Optional profile and verification fields do not block entry to Home.
- Unexpected API errors now keep their request ID through exception handling, log that ID with the traceback, and return it in both the error envelope and `X-Request-ID` response header.
- Candidate profile sections remain represented in onboarding state, but no longer block entry to Home when they are empty.
- Added database-independent onboarding state tests. Updated DB-backed onboarding cases to check real employer and college records.
- No new route, table, migration, or destructive database operation was added.

## 5. Frontend changes

- Login and signup finish through `/boot`, where the app resolves the principal and server onboarding state before selecting a role home.
- A failed onboarding check now presents a retry state rather than guessing that onboarding is required. Screens also offer retry after profile or institution reads fail.
- Session restoration is no longer invalidated by unsuccessful credentials. API 401 handling only clears the exact token attached to that request; the provider ignores an older token’s 401 after a newer credential has been accepted.
- Admin accounts land on `/employer/home`, see an explicit mobile-admin-unavailable notice, and cannot open employer-only mobile routes that would return 403.
- Login, signup, and onboarding request-error banners now show a valid server reference ID when one is available, so a user can report an actionable failure instead of only the generic sentence.
- Onboarding form fields now scroll inside a bounded area while Back/Skip/Continue stay in a visible footer. Keyboard avoidance is configured for both Android and iOS.
- Candidate onboarding profile details are optional, so login resolves to candidate Home without opening Basic profile or About You.
- Basic profile now offers “Skip profile setup”; the action rechecks the server onboarding state before routing to Home. Signup recognizes the server's body-level duplicate-email 409 even when it has no email field detail and offers “Sign in instead.”
- Existing candidate, employer, and college role trees remain distinct.

## 6. Database changes

None. The onboarding state is computed from existing records; no schema or migration changed.

## 7. Authentication flow

1. Login/signup call the existing unauthenticated auth routes.
2. On success the returned access token is recorded and stored through the serialized token store.
3. `/auth/me` resolves the canonical principal.
4. `/boot` reads `/onboarding/state` and chooses the role home or the resumable wizard.
5. Transient session or onboarding read errors preserve the token and show a retry action.

The server has no refresh flow in V1. Invalid or expired access tokens clear the matching stored token and send the user to sign-in.

## 8. Onboarding flow

The server remains authoritative. Candidate profile fields, education, skills, and photo do not gate Home. Employer completion still uses an active company membership; college completion still uses institution ownership and program records. If state cannot be read, the app waits or offers Retry rather than inventing a completion percentage.

## 9. Navigation changes

The role guard distinguishes loading, completed, incomplete, and unavailable onboarding results. A completed returning user stays in their own role tree through a failed background refresh. Admin can access only its employer-home landing route; other paths redirect back to that home. Every route declaration remains in `src/config/navConfig.ts`.

## 10. Security improvements

- Login/signup 401 responses without an attached bearer token cannot clear an existing session.
- A 401 for token A clears storage only if A is still the stored credential. The comparison and deletion are serialized with token writes.
- Unauthorized notifications carry the rejected token; a stale A response cannot supersede an accepted B login.
- Token storage remains SecureStore-backed on native platforms. Password policy and server-side role checks were not weakened.
- Backend registration already hashes passwords, rejects duplicate email with a database uniqueness constraint and rolls back the duplicate race; this work made no registration data-model changes.

## 11. Tests added or updated

- Frontend: auth/API 401 handling, token storage ordering, onboarding verdict and retry logic, role routing, and token supersession.
- Backend: pure onboarding-state tests and DB-backed employer/college onboarding coverage.
- The pre-existing untracked `src/auth/authFlows.test.ts` was preserved and updated only for the revised onboarding-read failure behavior.

## 12. Verification results

- `npm run typecheck` — passed.
- `npm run lint` — passed with no warnings.
- `npm test` — 87 test files passed, 2 skipped; 1,366 tests passed, 59 skipped (1,425 total).
- `npx expo-doctor` — passed 21/21 checks during this work.
- `npx expo export --platform android --clear` — Android bundle completed with the workspace `.env` configuration.
- A separate Android export with the EAS production API URL explicitly set also passed. The generated bundle contains `https://mahaa-backend-docker.onrender.com/api/v1` and does not contain the local API URL. This verifies build-time URL selection, not live API reachability.
- After the visible-footer and keyboard layout changes, `npm run typecheck`, `npm run lint`, `npm test`, and an Android export targeting the production API all passed. No Android device or emulator was attached, so native UI interaction could not be exercised here.
- Live `GET /api/v1/health` — 200, production environment.
- Live `GET /api/v1/ready` — 200, database check `ok`.
- Live synthetic `POST /api/v1/auth/signup` — three fresh attempts returned HTTP 500; a repeat attempt using one of those addresses also returned 500 instead of 409. No token or working test session was returned. The body used `request_id: "-"` before the local correlation fix.
- `python -m compileall -q app` — passed.
- `python -m pytest tests/test_onboarding_state_unit.py -q` — 3 passed.
- `python -m pytest tests/test_health.py::test_unexpected_error_preserves_request_id_for_support -q` — 1 passed.
- `python -m pytest tests/test_onboarding_state_unit.py tests/test_health.py::test_unexpected_error_preserves_request_id_for_support -q` — 5 passed, including a candidate with an empty profile and request-ID preservation.
- `python -m pytest tests/test_p3_onboarding.py -q -rs` — 17 skipped because `TEST_DATABASE_URL` is not configured.
- `python -m pytest tests/test_p3_onboarding.py -q -rs` — 17 skipped because `TEST_DATABASE_URL` is not configured.
- The full backend run collected 1,532 items but stalled at `tests/test_docs_exposure.py::test_production_serves_none_of_the_documentation_routes`. A focused rerun of that file stalled at the same first test, so both runs were interrupted; no full-suite result is claimed.

## 13. Remaining blockers

- PostgreSQL-backed onboarding tests require `TEST_DATABASE_URL`.
- Live Render health and readiness are reachable, but production signup returns HTTP 500. Three fresh synthetic registrations failed; repeating one address also returned 500 instead of a duplicate-account 409, so no working test account was confirmed. The response did not provide a usable request ID (`-`). The production exception cannot be fixed safely without the Render traceback or schema/migration status. `/ready` only proves the database answers `SELECT 1`; it does not prove the signup tables/columns are current.
- The candidate direct-to-Home rule is only in this workspace. It must reach the deployed backend before an existing installed app can observe the new completed state. The mobile bundle also builds with the matching optional-step metadata.
- The deployed Android UI was not available to automate. No signed EAS APK or device installation was produced.
- This checkout's backend `.env` points to localhost, so a read-only production schema/migration inspection was not possible from the available configuration.

## 14. Independent review results

- **Engineering:** Confirmed no admin redirect loop after the final route changes; admin remains on `/employer/home`, and other employer paths redirect back. Typecheck passed.
- **Security:** Confirmed the old-token 401 race is closed by token-aware notifications, the accepted-credential guard, and serialized compare-and-clear. The helper tests do not simulate the provider timing end-to-end.
- **Product/UX:** Confirmed the college Programs retry state removes the failed-institution dead end; profile/onboarding read failures now also expose retry instead of leaving the user stranded.

## 15. Deployment requirements

Deploy the backend candidate onboarding rule so existing clients receive a completed state and route candidates to Home. The fresh-signup HTTP 500 remains a separate production issue; its traceback or migration revision is needed before that failure can be repaired without guessing. No commit, push, or deployment was performed because the supplied execution instructions prohibit it without separate authorization.
