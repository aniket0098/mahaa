# Phase 41 — Authentication and Onboarding Recovery

**Date:** 2027-01-01  
**Scope:** MahaJob Expo mobile app and its existing FastAPI API. Changes are local to this workspace; no commit, push, EAS build, or deployment was performed.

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
- No source-level signup route or payload mismatch was found: the mobile client matches the registered `POST /auth/signup` contract. The production network error itself could not be confirmed against the live service in this run.

## 3. Repository findings

- The mobile app is Expo SDK 57 (`expo` `~57.0.34`) with routes under `src/app/`, API modules under `src/api/`, and one centralized HTTP client.
- The checked-out backend is under `backend/` (the attachment describes it as `apps/api`). Its v1 router already registers `/auth/signup`, `/auth/login`, `/auth/me`, `/onboarding/state`, `/profile/completeness`, companies, institutions, and programs.
- V1 auth issues access tokens only. There is no refresh-token endpoint or refresh-token response field, so expired access tokens must return to sign-in.
- EAS preview and production configuration point at `https://mahaa-backend-docker.onrender.com/api/v1`. A live production response was not verified.
- The requested `../../docs/MOBILE_RN_ARCHITECTURE.md` was not present at the resolved `C:\docs\MOBILE_RN_ARCHITECTURE.md` location in this checkout. Existing route and API structure was inspected before editing.

## 4. Backend changes

- `backend/app/services/completeness.py` can optionally count active company memberships, owned institutions, and programs. These workspace reads are requested for onboarding state only; ordinary profile completeness remains unchanged.
- `backend/app/services/onboarding.py` now derives employer company and college institution/program steps from those server records. Optional profile and verification fields do not block entry to Home.
- Added database-independent onboarding state tests. Updated DB-backed onboarding cases to check real employer and college records.
- No new route, table, migration, or destructive database operation was added.

## 5. Frontend changes

- Login and signup finish through `/boot`, where the app resolves the principal and server onboarding state before selecting a role home.
- A failed onboarding check now presents a retry state rather than guessing that onboarding is required. Screens also offer retry after profile or institution reads fail.
- Session restoration is no longer invalidated by unsuccessful credentials. API 401 handling only clears the exact token attached to that request; the provider ignores an older token’s 401 after a newer credential has been accepted.
- Admin accounts land on `/employer/home`, see an explicit mobile-admin-unavailable notice, and cannot open employer-only mobile routes that would return 403.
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

The server remains authoritative. Only required steps gate Home. Employer completion uses an active company membership; college completion uses institution ownership and program records. Candidate optional profile fields, photo, and verification do not create an endless return-to-onboarding loop. If state cannot be read, the app waits or offers Retry rather than inventing a completion percentage.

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
- `npm test` — 87 test files passed, 2 skipped; 1,364 tests passed, 59 skipped (1,423 total).
- `npx expo-doctor` — passed 21/21 checks during this work.
- `npx expo export --platform android --clear` — Android bundle completed with the workspace `.env` configuration.
- A separate Android export with the EAS production API URL explicitly set also passed. The generated bundle contains `https://mahaa-backend-docker.onrender.com/api/v1` and does not contain the local API URL. This verifies build-time URL selection, not live API reachability.
- `python -m compileall -q app` — passed.
- `python -m pytest tests/test_onboarding_state_unit.py -q` — 3 passed.
- `python -m pytest tests/test_p3_onboarding.py -q -rs` — 17 skipped because `TEST_DATABASE_URL` is not configured.
- The full backend run collected 1,532 items but stalled at `tests/test_docs_exposure.py::test_production_serves_none_of_the_documentation_routes`. A focused rerun of that file stalled at the same first test, so both runs were interrupted; no full-suite result is claimed.

## 13. Remaining blockers

- PostgreSQL-backed onboarding tests require `TEST_DATABASE_URL`.
- Live Render health/API reachability and the deployed app’s login path were not verified. The public service was inaccessible to the available check, so this report does not claim the production service is healthy or that the fix is already live.
- No signed EAS APK or device installation was produced.

## 14. Independent review results

- **Engineering:** Confirmed no admin redirect loop after the final route changes; admin remains on `/employer/home`, and other employer paths redirect back. Typecheck passed.
- **Security:** Confirmed the old-token 401 race is closed by token-aware notifications, the accepted-credential guard, and serialized compare-and-clear. The helper tests do not simulate the provider timing end-to-end.
- **Product/UX:** Confirmed the college Programs retry state removes the failed-institution dead end; profile/onboarding read failures now also expose retry instead of leaving the user stranded.

## 15. Deployment requirements

Build and release a new Android production artifact from these changes, then verify login, session restoration, onboarding resume, and role-home routing on an installed build against the production API. Backend changes must also be deployed before the new employer/college onboarding counts can affect production state. No commit, push, or deployment was performed because the supplied execution instructions prohibit it without separate authorization.
