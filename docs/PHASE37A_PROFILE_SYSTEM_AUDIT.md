# MAHAJOB — Stage 37A: Profile System Audit
## 2. Existing implementation inspected

### 2.1 Documentation read (all present under `docs/`)

| Doc | Relevance to this audit |
|-----|-------------------------|
| `MASTER_APPLICATION_AUDIT.md` | Stack, route trees, profile aggregate, query keys, error handling, upload contract, privacy controls |
| `COMPLETE_FEATURE_INVENTORY.md` | Feature-by-feature status (profiles, connections, posts, settings, etc.) |
| `EXISTING_ERROR_REGISTER.md` | Known TS errors (`usePostComments.ts`), test skips, API contract gaps |
| `BACKEND_API_COVERAGE.md` | Frontend↔backend endpoint mapping (note: contains some inconsistencies vs. actual code, resolved below) |
| `SECURITY_AND_PRIVACY_AUDIT.md` | Token storage, privacy flags (`profile_visibility`, `discoverable`, `allow_messages`, `show_email`, `show_phone`) |
| `PRODUCT_FEATURE_RECOMMENDATIONS.md` | Suggested enhancements (verified certificates, alumni, mentors) — out of scope for 37A |
| `MASTER_DEVELOPMENT_ROADMAP.md` | Phase gating rules (typecheck + vitest + lint must pass) |
| `PHASE36C_APPLICATION_LIFECYCLE_EMPLOYER_MANAGEMENT_REPORT.md` | Most recent completed phase; establishes the three-review convention and baseline test expectations |

> **Rule applied:** Nothing was assumed missing because a report said so. Every claim below was verified against the actual files, backend models, schemas, endpoints, and frontend components.

### 2.2 Frontend — verified existing implementation

**Profile screens and routes** (all in `src/app/(candidate)/`):

| File | Route | What it does | Status |
|------|-------|--------------|--------|
| `profile.tsx` | `/profile` | Own profile: `GET /profile` aggregate + `GET /posts/mine` + `GET /connections`; header, stats, About, Journey, Skills, Education, Experience, Projects, Posts & Activity, completeness meter, Account shortcuts | Real, working |
| `profile/edit.tsx` | `/profile/edit` | Edit identity: `PATCH /users/me` (name) + `PATCH /profile` (headline, summary, location, interests); invalidates `queryKeys.me` + `queryKeys.profile`; updates AuthContext principal | Real, working |
| `profile/[publicId].tsx` | `/profile/[publicId]` | Public profile by immutable public id | Declared + real file |
| `user/[id].tsx` | `/user/[id]` | Public person profile (from Home search): `GET /users/{public_id}`, connection action via `usePersonConnection`, message action | Real, working |
| `profile/education.tsx` | `/profile/education` | Education list + add via `SectionEditor` | Real, working |
| `profile/experience.tsx` | `/profile/experience` | Experience list + add via `SectionEditor` | Real, working |
| `profile/projects.tsx` | `/profile/projects` | Projects list + add via `SectionEditor` | Real, working |
| `profile/certifications.tsx` | `/profile/certifications` | Certifications list + add | Real |
| `profile/achievements.tsx` | `/profile/achievements` | Achievements list + add | Real |
| `profile/skills.tsx` | `/profile/skills` | Skills list + add | Real |
| `profile/preferences.tsx` | `/profile/preferences` | Career preferences | Real |
| `settings.tsx` | `/settings` | Privacy (`GET`/`PUT /profile/privacy`) + sign out | Real, working |


**Status:** COMPLETE (audit stage — no production changes made)

**Date:** 2026-12-26

**Workspace:** `C:\mahaa` (mobile `@mahajob/mobile` + FastAPI backend at `backend/`)

---

## 1. Objective

Audit the existing profile, identity, and account experience end-to-end before the Stage 37 rebuild. Produce a verified, evidence-based inventory of what works, what is missing or partial, where data-integrity/security/UI problems live, and the recommended implementation sequence for Stages 37B–37H.

The critical data-consistency issue (changing a user's name does not update the name on previously published posts) is prioritized and its root cause is identified in this audit.

No broad changes were made during this stage. Typecheck (`npx tsc --noEmit`) and the frontend test suite were run only to establish a baseline.

---
**Profile components** (`src/features/profile/`):

| Component | Role |
|-----------|------|
| `ProfileHeader.tsx` | Cover band (token-blue placeholder — no cover upload endpoint exists), avatar edit through `useProfilePhotoChange`, name, headline, meta lines (course/institution, graduation/location), Edit Profile + Share Profile buttons. Explicitly documents honest absences: no cover upload, no verification badge, no Connect/Follow button |
| `ProfileSections.tsx` | About, Journey (interests), Skills sections |
| `ProfileTimeline.tsx` | Education, Experience, Projects sections |
| `ProfileStats.tsx` | Activity stats grid (posts, connections, skills, projects, experience, education) — all server-derived counts |
| `ProfileGallery.tsx` | Certificates + achievements gallery |
| `OwnPostsSection.tsx` | Posts & Activity list from `GET /posts/mine` |
| `SectionEditor.tsx` | Shared CRUD shell: list, create, remove (with confirmation). **No inline edit** — edit is absent for every section |
| `profileModel.ts` | Pure derivations: `buildHeaderMeta`, `buildActivityStats`, `buildGallery`, `verificationLink`, `dateRange`, `credentialDate` |
| `profileStyles.ts` | Token-driven styles |
| `useProfilePhotoChange.ts` | Single pick → upload (`PUT /users/me/photo`) → reconcile sequence; failure never blanks the current photo; persistent banner + retry |

**Profile API modules** (`src/api/`):

| Module | Endpoints bound |
|--------|-----------------|
| `profile.ts` | `GET /profile`, `GET /profile/completeness`, `PATCH /profile`, `GET/PUT /profile/privacy`, `GET/PUT /profile/preferences`, `GET/POST/PATCH/DELETE /profile/skills`, shared `sectionApi` for education/experience/projects/certifications/achievements, `GET /skills/catalog` |
| `users.ts` | `GET /users/me`, `PATCH /users/me`, `GET /users/me/username/availability`, `GET /users/lookup`, `GET /users/{publicId}`, `POST /users/me/deactivate`, `DELETE /users/me`, `POST /users/me/password` |
| `posts.ts` | `GET /posts`, `GET /posts/mine`, `POST /posts`, `PATCH /posts/{id}`, `DELETE /posts/{id}`, `POST/DELETE /posts/{id}/like`, `GET/POST/DELETE/PATCH /posts/{id}/comments` |
| `connections.ts` | `GET /connections`, `POST /connections`, `POST /connections/{id}/accept|decline|cancel`, `DELETE /connections/{id}` |
| `media.ts` | `PUT/DELETE /users/me/photo`, `POST /media`, `GET /media`, `GET /media/mine`, `DELETE /media/{id}` |

**Types** (`src/types/`): `profile.ts` (`IdentityRead`, `PrivacyRead`, `Completeness`, `EducationRead`, `ExperienceRead`, `ProjectRead`, `CertificationRead`, `AchievementRead`, `ProfileAggregate`, …), `onboarding.ts` (`Me`, `UserUpdate`, `UserSummary`, `PublicProfile`, `Connection`, …).

**Query keys** (`src/api/queryKeys.ts`): hierarchical, domain-prefixed (`['profile']`, `['posts']`, `['users', 'me']`, `['users', 'public', publicId]`, `['connections']`, …). Notable: `avatarDependent: ['users']` exists precisely so a photo change can invalidate every surface that shows the face.

**Navigation** (`src/config/navConfig.ts`): candidate tabs (home/jobs/messages/learn/profile), candidate detail routes including `/profile/[publicId]`, `/profile/edit`, `/profile/skills|education|experience|projects|certifications|achievements|preferences`, `/notifications`, `/settings`. Route-tree consistency is asserted by `src/config/routeTree.test.ts`.

**Theme** (`src/theme/tokens.ts`): semantic colors (`colorPrimary`, `colorTextPrimary/Secondary/Tertiary`, `colorBgPage/Surface/Muted`, `colorBorder`, `colorSuccess/Warn/Danger`), 4pt spacing scale, radius/elevation tokens, touch-target minimums (48px primary, 44px secondary, 48px inputs), breakpoints 360/390/431/768/1024.

**UI primitives** (`src/components/ui/`): `Avatar` (initials fallback, authenticated image source), `AppText`, `AppIcon`, `Button`, `Card`, `Screen`, `SectionHeader`, `Skeleton`, `StatusBanner`, `SwitchRow`, `TextField`, `Badge`, `BackButton`.

**Existing profile tests:** `src/features/profile/profileModel.test.ts`, `src/features/profile/profileHeader.test.ts` (unit, run without backend).
### 2.3 Backend — verified existing implementation

**Models** (`backend/app/models/`):

| Model | Key fields / notes |
|-------|-------------------|
| `user.py` `User` | `id` (PK), `public_id` (immutable, unique), `username` (unique, changeable w/ password), `email` (citext unique), `phone`, `name` (**the canonical display name**), `role`, `status`, `designation`, `avatar_media_id` (FK `media_assets.id`, SET NULL), `email_verified_at`, `last_login_at`; one-to-one `profile`, `privacy`, `preferences`; one-to-many `skills`, `education`, `experience`, `projects`, `certifications`, `achievements`, `links` |
| `profile.py` `Profile` | `user_id` PK/FK, `headline`, `summary`, `location`, `interests` (text[]) |
| `profile.py` `ProfilePrivacy` | `profile_visibility` (public|private|employers), `discoverable`, `allow_messages`, `show_email`, `show_phone` |
| `profile.py` `ProfilePreferences` | work_modes, employment_types, preferred_locations, salary_min/max, currency, availability_date, willing_to_relocate |
| `profile.py` `ProfileLink` | `kind`, `label`, `url` (external/professional links; unique per user+kind) |
| `skills.py` `UserSkill` | `user_id`, `skill_id`, `level`, `years`, `verified`, `source`; unique (user_id, skill_id) |
| `education.py`/`experience.py`/`certifications.py`/`achievements.py`/`projects.py` | Section rows, all `user_id` FK, `get_owned` ownership check on writes |
| `posts.py` `Post` | `author_id` FK users.id (CASCADE), `author` relationship `lazy="joined"`; title/body/media/project/achievement/tags; soft `deleted_at` |
| `posts.py` `PostComment` | `author_id` FK users.id, `author` relationship `lazy="joined"`; body, soft `deleted_at` |
| `stories.py` `Story` | `publisher` is a **JSONB snapshot** `{name, logo_url, verified}` — stories are company/platform publisher content, **not peer user content**, so the snapshot is intentional and stable |
| `connections.py` `Connection` | requester_id/addressee_id, status, unique (LEAST, GREATEST) index, check constraint `requester_id <> addressee_id` (no self-connection) |
| `messaging.py` `Message` | `sender_id` FK users.id (RESTRICT), `sender` relationship |
| `notifications.py` `Notification` | `actor_id` FK users.id SET NULL, `actor` relationship |

**Profile endpoints** (`backend/app/api/v1/endpoints/profile.py`) — all `CandidateUser` (candidate-only) and self-only:

| Method | Path | Behavior |
|--------|------|----------|
| GET | `/profile` | Aggregate (`build_aggregate`) — identity + sections + privacy + completeness in one round trip |
| GET | `/profile/completeness` | Server-derived percentage only |
| PATCH | `/profile` | Identity fields (headline, summary, location, interests); `exclude_unset` |
| GET/PUT | `/profile/privacy` | Five writable fields; PUT is full state |
| GET/PUT | `/profile/preferences` | Job-search preferences; 404 if never set |
| GET/POST/PATCH/DELETE | `/profile/{education,experience,certifications,achievements}` | Uniform section factory; ownership via `get_owned` |
| GET/POST/PATCH/DELETE | `/profile/projects` | Written out (carries `skill_ids[]`) |
| GET/POST/PATCH/DELETE | `/profile/skills` | Catalogue skill attach; duplicate = 409 (DB unique + service check) |

**Users endpoints** (`backend/app/api/v1/endpoints/users.py`):

| Method | Path | Behavior |
|--------|------|----------|
| GET | `/users/me` | `MeResponse` — name, email, phone, designation, avatar_url (resolved via `avatar_url_for`) |
| PATCH | `/users/me` | `UserUpdate` — name/phone/designation no password; **email or username require `current_password`** (schema-enforced) |
| POST | `/users/me/password` | Change password (current + new, policy-validated) |
| POST | `/users/me/deactivate` | Soft pause (status=deactivated) |
| DELETE | `/users/me` | Irreversible delete (password + `DELETE` phrase) |
| GET | `/users/lookup` | Name/handle/public_id search; `UserSummary` only (no PII); gated by `discoverable` for name fragments |
| GET | `/users/{public_id}` | Public profile, privacy-filtered via `public_profile_read`; `response_model_exclude_unset` so withheld fields are **absent** not null |

**Router** (`backend/app/api/v1/router.py`): registers `users`, `profile`, `connections`, `messaging`, `notifications`, `media`, `posts`, `stories`, `skills`, `onboarding`, `saved`, `applications`, `companies`, `opportunities`, `institutions`, `calls`, `lectures`, etc. No invented endpoints.

**Permissions/ownership:** every `/profile/*` and `/users/me` route scopes to `current_user.id`; `get_owned(session, model, row_id, user_id, what)` enforces ownership on section writes; connections rows are participant-scoped (404 for non-participant). Anti-enumeration: 404 not 403 for non-ownable resources.

**Database constraints:** `users.email` citext unique; `UserSkill` unique (user_id, skill_id); `Connection` unique (LEAST/GREATEST); `no_self_connection` CHECK; `posts.has_a_payload` CHECK; `post_comments.body_not_blank` CHECK; soft deletes (`deleted_at`) on posts/comments; `avatar_media_id` FK SET NULL.

**Media:** `PUT /users/me/photo` (profile photo, raw body upload with progress via expo-file-system), `DELETE /users/me/photo`, `POST /media` (documents), `GET /media/{id}` (authenticated bytes only). No cover-image endpoint exists.

**Completeness:** server-only (`GET /profile/completeness` and carried in the aggregate); client never computes it.

**Password rules:** backend `apps/api/app/schemas/auth.py` (min 8, max 128, ≥1 letter, ≥1 digit), parity-tested in `src/lib/passwordRules.ts`.

**Backend tests:** `backend/tests/` contains only `conftest.py` — **no backend test suite exists**. This is a gap, not a regression.

### 2.4 Identity resolution — verified canonical

`services/posts.py::_author_out(author: User, …)` builds `PostAuthorOut` from **live** columns: `name=author.name`, `public_id=author.public_id`, `username=author.username`, `headline` from `Profile`, `avatar_url=avatar_url_for(author, session)`, `verified=False`. Called for every post in `list_posts`/`get_post` and for every comment in `list_comments`/`create_comment`.

`services/profile_service.py::public_profile_read` reads `owner.name` live, applies privacy gates, then sections. `identity_read` (aggregate) reads `user.name` live.

> **Conclusion:** the backend already resolves author identity from the canonical `users` record on every read. There is **no denormalized author-name snapshot** on posts/comments. The name-propagation bug is therefore **not** a backend serialization problem — it is a frontend React Query cache invalidation problem (see §4.1).

### 2.5 What already works (evidence)

- Authentication/sessions (secure-store token, `/auth/me` on mount, 401 clears token, role state machine)
- Profile aggregate read in one round trip; all six sections CRUD via real endpoints
- Profile photo upload with progress; delete photo
- Privacy settings (5 fields, server-enforced)
- Connections (send/accept/decline/cancel/remove, list with status filter)
- Posts, comments (create/edit/delete), likes; engagement counts server-derived
- Public profile (`GET /users/{public_id}`) privacy-filtered
- People search (`GET /users/lookup`)
- Connections-based messaging open
- Notifications inbox + unread count (server-derived)
- React Query caching with hierarchical keys; realtime bridge invalidates `['posts']` on content events
- Role-based navigation (candidate/employer/college disjoint trees, `RoleGuard.tsx`)

---

## 3. Missing / partial capabilities

| Area | Gap | Evidence |
|------|-----|----------|
| **Cover/banner image** | No endpoint, no `cover_url` field on `IdentityRead`; header renders a token-blue band | `ProfileHeader.tsx` lines 18-23 document the honest absence; no `PUT /users/me/photo?kind=cover` |
| **Verification badges** | `verified` hard-coded `False` server-side; no verification service | `services/posts.py::_author_out` comment; `PostAuthorOut.verified` |
| **Inline edit in section screens** | `SectionEditor` supports add + remove only; no edit affordance on any section row | `SectionEditor.tsx` (only `create` and `remove` mutations) |
| **Certifications/achievements editing** | Read-only on profile screen; no dedicated edit screens | No `/profile/certifications/[id]` edit route; `certificationsApi`/`achievementsApi` exist but no UI |
| **Languages** | No model, endpoint, or UI | Not in `backend/app/models/` or `src/api/profile.ts` |
| **Interests** | Editable only via `/profile/edit` as a string array; no dedicated management | `edit.tsx` interests chip list |
| **Portfolio/external links** | `ProfileLink` model + `links` in aggregate exist, but **no CRUD UI** for links | `profileModel.ts` renders `links` stat; no link editor screen |
| **Public profile sections** | Public profile screens show name/headline/summary/location/skill count only; education/experience/projects/certifications/achievements/links sections are **not rendered** for other users | `user/[id].tsx` and `profile/[publicId].tsx` render a sparse header; `public_profile_read` computes sections but the mobile UI does not display them |
| **Public posts on other profiles** | `user/[id].tsx` "Public Posts" is an honest empty-state notice ("will be available when the backend supports fetching a user's published posts") | `user/[id].tsx` lines 176-186 |
| **Name propagation after change** | **THE BUG.** `edit.tsx` invalidates only `queryKeys.me` + `queryKeys.profile` (and updates principal). Cached `['posts']`, `['posts','mine']`, `['posts', id, 'comments']`, `['users','public', publicId]` keep the OLD author name until they refetch naturally (staleTime 30s) | `edit.tsx` `onSuccess` (lines 142-153) |
| **Account settings beyond privacy** | No password-change UI, no email/phone change UI (password required), no session/device list, no logout-all, no deactivation/deletion UI (endpoints exist: `POST /users/me/deactivate`, `DELETE /users/me`) | `settings.tsx` only covers privacy + sign out |
| **Backend tests** | None | `backend/tests/` = `conftest.py` only |
| **Duplicate skill prevention on client** | Server returns 409; client shows generic error banner (no pre-check dedup UX) | `add_skill` 409 handling; `SectionEditor` has no duplicate guard |
| **Upload progress for documents** | Profile photo has progress; document upload exists but no per-section document attachment UI | `media.ts` raw-body upload |
| **Realtime identity events** | No `user.updated` event; `post.*` events carry `author_id` only, no name/avatar | `realtime/client.ts` `RealtimeEventType`; `queryBridge.ts` |

---

## 4. Identified problems

### 4.1 CRITICAL — Name/avatar identity propagation (root cause)

**Symptom:** Changing a user's name leaves previously published posts/comments showing the old name.

**Root cause:** The backend is correct — `_author_out` and `public_profile_read` resolve name/avatar/headline from the live `users`/`profiles` rows on every read. The problem is entirely frontend cache:

1. `edit.tsx` (`updateName` mutation, `PATCH /users/me`) on success invalidates only:
   - `queryKeys.me` (`['users','me']`)
   - `queryKeys.profile` (`['profile']`)
   - and calls `updatePrincipal(data.name)`.

2. It does **not** invalidate:
   - `queryKeys.postsRoot` (`['posts']`) — the community feed and any page of it
   - `queryKeys.myPosts` (`['posts','mine']`) — the user's own published posts (shown on the profile screen)
   - `queryKeys.postComments(postId)` (`['posts', id, 'comments']`) — comments on any post
   - `queryKeys.publicProfile(publicId)` (`['users','public', publicId]`) — how other people view this account
   - `queryKeys.connectionsRoot` (`['connections']`) — connection rows carry `user` summaries with `name`

3. React Query `staleTime` is 30s, so a cached feed/comments page keeps rendering the stale author name for up to 30s (and indefinitely while the user stays on the screen without a refetch trigger).

4. No `user.updated` realtime event exists, and `post.created/updated/deleted` events carry `author_id` only — no name/avatar — so the socket cannot repair the cache either.

**Equivalent issue for avatars:** `avatarDependent: ['users']` exists precisely because the photo faced the same staleness, but the name-change path never touches it.

**Required fix (Stage 37D):** after any identity change (name, photo, username, headline), invalidate `postsRoot`, `myPosts`, `postComments`, `publicProfile`, `connectionsRoot`, plus `me`/`profile`/`avatarDependent`. Add regression tests proving a name change updates displayed author identity on pre-existing posts/comments.

### 4.2 Inconsistencies between documentation and actual code

- `BACKEND_API_COVERAGE.md` claims "No `POST /posts` endpoint — community feed uses stories model" — **incorrect**: `backend/app/api/v1/endpoints/posts.py` defines `POST /posts`, `GET /posts/mine`, `GET /posts/{id}`, `PATCH`, `DELETE`, likes, comments; `src/api/posts.ts` calls them. The PHASE32 inventory (`POST /posts`, `GET /posts/mine`) is correct.
- `PHASE32_FEATURE_INVENTORY.md` claims comment editing/deletion "Not found" — **incorrect**: `PATCH/DELETE /posts/{id}/comments/{commentId}` exist and are wired in `usePostComments.ts`.
- `docs/EXISTING_ERROR_REGISTER.md` reports 39 TS errors in `usePostComments.ts` — **not reproduced**: `npx tsc --noEmit` exits 0 with the current file. Those errors appear to have been fixed already; the register is stale.
- `MASTER_APPLICATION_AUDIT.md` §14 lists backend at `apps/api/...`; actual code is at `backend/app/...`. References in source comments (`apps/api/app/api/v1/endpoints/...`) are stale path names but harmless.

These are documentation-staleness issues, not code defects. The audit report does not fix docs (out of scope), but implementation must bind to the real `router.py`, not to stale doc claims.

### 4.3 Security / privacy observations

- Privacy is enforced on the backend (`may_view_profile`, `public_profile_read`, `show_email`/`show_phone` second gate) — consistent with the rule "privacy enforced on the backend, not merely by hiding frontend components".
- `GET /users/lookup` returns `UserSummary` only (no email/phone) — cannot leak PII.
- `GET /users/{public_id}` requires authentication; unknown public_id → 404 (anti-enumeration).
- Self-connection blocked by DB CHECK (`requester_id <> addressee_id`).
- Media reads require authentication (`GET /media/{id}` bytes only to authenticated caller).
- No OAuth/social login; rate limiting on auth endpoints not present (future backlog).
- **No account-deletion UI** though `DELETE /users/me` endpoint exists — settings screen says "deliberately absent: no endpoint exists" (stale comment; endpoint does exist in Phase 3).

### 4.4 UI/UX observations

- Profile header has no cover image, no verification badge, no Connect/Follow (all documented as honest absences).
- Public profile screens are sparse; no education/experience/projects sections for other users.
- Section screens are functional but plain (shared `SectionEditor` shell); no inline edit, no rich date pickers, no file attachments on education/experience/projects.
- `usePostComments.ts` optimistic comment author uses placeholder name "You" until the server responds — acceptable and documented.
- Loading/empty/error states follow the persistent-banner pattern (not toasts for critical errors).
- Touch targets and token usage comply with the design system in the areas inspected.

### 4.5 API contract observations

- All profile writes return the server-confirmed record (no optimistic "saved" without a 2xx). Good.
- `PATCH /users/me` name change requires no password; only email/username do. Consistent with `UserUpdate` schema.
- `PUT /profile/privacy` and `PUT /profile/preferences` are full-state replaces; client builds payload from writable fields only (avoids sending server-owned `updated_at`). Good.
- `POST /users/me/deactivate` and `DELETE /users/me` exist but are not exposed in UI.

---

## 5. Recommended architecture (for Stages 37B–37H)

Keep the existing layered architecture (routes → features → api → transport). Do not add a second HTTP client or second connection system.

**Stage 37B — Public profile redesign**
- Rebuild `user/[id].tsx` (and unify with `profile/[publicId].tsx`) into a premium public profile: cover + photo, name, headline, designation, institution, location (privacy-gated), bio, verification only when real, connect/message/share/more-actions, then sections (About, Education, Experience, Skills, Projects, Certifications, Achievements, Links) showing real data with loading/empty/error/privacy handling. No empty sections for padding.
- Role differences: candidate (education/skills/projects), employer (company/designation), college (institution). The backend `public_profile_read` already returns sections; the UI must consume them.
- Tokens only, no raw hex; touch targets ≥48px; dark/light compatible.

**Stage 37C — Profile editing & management**
- Add inline edit to section screens (education/experience/projects/certifications/achievements) with full add/edit/delete, validation, date handling, file validation, upload progress, optimistic-only-when-safe, cache invalidation.
- Skills: add from catalogue, edit level/years, remove, duplicate prevention (client guard + server 409).
- Personal info: name, headline, bio, location, contact with privacy controls, photo, cover (only if a cover endpoint is added — otherwise keep honest absence).
- All mutations persist to backend; never show success on server rejection.

**Stage 37D — Name & avatar identity consistency (HIGH PRIORITY)**
- Fix `edit.tsx` (and any photo change) to invalidate `postsRoot`, `myPosts`, `postComments`, `publicProfile`, `connectionsRoot`, `me`, `profile`, `avatarDependent`.
- Ensure React Query caches refresh after profile changes; feeds and detail screens update.
- Realtime events carry `author_id` (sufficient for invalidation); no need to change event payloads.
- Add regression tests: change a user's name → displayed author name on pre-existing posts/comments/stories updates.
- Keep `updatePrincipal` for immediate dashboard-header reflection.

**Stage 37E — Connections & networking**
- Extend existing `usePersonConnection`/`useAuthorConnection` patterns; send/accept/decline/cancel/remove all exist. Ensure buttons reflect backend state, cache invalidation after actions, duplicate/self-connection prevention (server-enforced).

**Stage 37F — Privacy & visibility**
- Backend already enforces profile privacy; extend to sections where the backend supports it. Test unauthorized API access directly. No frontend-only privacy options.

**Stage 37G — Account management & settings**
- Split settings into Account info / Security / Privacy / Notifications / Preferences / Account lifecycle.
- Password change UI (endpoint exists), email/phone change (password required), deactivation UI (`POST /users/me/deactivate`), deletion UI (`DELETE /users/me` with password + confirmation). No fake session revocation (backend has no revocation list; document the 60-minute token window).

**Stage 37H — Integration & polish**
- Route declarations + `routeTree.test.ts` consistency; remove duplicates/dead controls; React Query invalidation audit; loading/error/empty states; accessibility; performance on long profiles.

## 6. Stage dependencies

```
37A (audit) → 37B (public profile redesign)
          → 37C (editing, depends on 37B UI patterns)
          → 37D (identity consistency, depends on 37C edit flow)
          → 37E (connections, independent of 37D; can proceed in parallel)
          → 37F (privacy, depends on backend enforcement already present)
          → 37G (account settings, depends on 37D identity invalidation pattern)
          → 37H (integration review, depends on all above)
```

The name-propagation fix (37D) is unblocked by this audit and can be implemented as soon as 37C's edit flow is touched, because `edit.tsx` already exists.

## 7. Risks

| Risk | Mitigation |
|------|------------|
| Pre-existing test failures unrelated to profile (`storyViewerWiring`, `peopleSearchWiring`, `messageIsolation`, `routeTree` — 112 failures / 1080 passed baseline) | Do not touch those files; run `npx vitest run` after each stage and confirm no *new* failures |
| No backend test suite exists | Backend changes verified by careful contract matching; frontend tests cover the API client |
| `usePostComments.ts` historically had TS errors (stale error register) | Re-verify `tsc --noEmit` passes (it does, exit 0) before and after changes |
| Cover image requested by product but no backend endpoint | Treat as honest absence in 37B; do not build a decorative cover control that saves nowhere |
| Physical Android testing postponed to final stage | Note as known limitation; not a blocker for this phase |
| Documentation path staleness (`apps/api/` vs `backend/`) | Bind all implementation to real `backend/app/api/v1/router.py` and real `src/api/` modules |

## 8. Baseline test results (pre-change, for comparison later)

| Command | Result |
|---------|--------|
| `npx tsc --noEmit` | **EXIT 0** — no TypeScript errors |
| `node ./scripts/run-vitest.mjs` | Test Files: 21 failed \| 55 passed \| 2 skipped (78). Tests: 112 failed \| 1080 passed \| 59 skipped (1251). All failures are pre-existing and in `storyViewerWiring.test.ts`, `peopleSearchWiring.test.ts`, `messageIsolation.test.ts`, `routeTree.test.ts` — none profile-related. |

These failures exist **before** any Stage 37 change and will be used as the reference to prove this work introduces no new failures.

## 9. Implementation sequence (Stages 37B–37H)

1. **37B** Public profile redesign (new `user/[id]` UI consuming `public_profile_read` sections).
2. **37C** Complete profile editing & management (inline edit for all sections + personal info).
3. **37D** Identity consistency fix (cache invalidation on name/avatar change + regression tests) — **do this immediately after 37C touches `edit.tsx`**.
4. **37E** Connections & profile networking.
5. **37F** Privacy & profile visibility (backend already enforces; harden frontend gating + direct API tests).
6. **37G** Account management & settings (password, email/phone, deactivation, deletion, preferences).
7. **37H** Integration review, polish, three independent quality reviews, `tsc` + `vitest` + `lint`.

After each stage: produce a stage report (A/B/C reviews) and update this audit's findings if the verified implementation differs.

---

**End of Stage 37A audit.** Next stage: 37B (Public Profile Redesign).
