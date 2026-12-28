# MAHAJOB — Stage 37C: Profile Editing Audit

**Status:** COMPLETE (audit stage — no production changes made yet)  
**Date:** 2026-12-27  
**Workspace:** `C:\mahaa`

---

## 1. Objective

Audit every profile section end-to-end before the Stage 37C rebuild. Produce a verified, evidence-based inventory of existing screens, backend contracts, CRUD status, missing operations, validation rules, and cache dependencies. Every claim verified against actual files.

---

## 2. Profile sections — audit table

| # | Section | Screen | Route | Backend endpoint | CRUD | Inline edit? | Delete? | Query keys |
|---|---------|--------|-------|-----------------|------|--------------|---------|------------|
| 1 | Basic info (name, headline, summary, location, interests) | `profile/edit.tsx` | `/profile/edit` | `PATCH /users/me`, `PATCH /profile` | Read + update | No | N/A | `['users','me']`, `['profile']` |
| 2 | Education | `profile/education.tsx` | `/profile/education` | `GET/POST/PATCH/DELETE /profile/education` | List + create + remove | **No** | Yes | `['profile','education']` |
| 3 | Work experience | `profile/experience.tsx` | `/profile/experience` | `GET/POST/PATCH/DELETE /profile/experience` | List + create + remove | **No** | Yes | `['profile','experience']` |
| 4 | Skills | `profile/skills.tsx` | `/profile/skills` | `GET/POST/PATCH/DELETE /profile/skills`, `GET /skills/catalog` | List + create + remove | Edit level/years API only, no UI | Yes | `['profile','skills']` |
| 5 | Projects | `profile/projects.tsx` | `/profile/projects` | `GET/POST/PATCH/DELETE /profile/projects` | List + create + remove | **No** | Yes | `['profile','projects']` |
| 6 | Certifications | `profile/certifications.tsx` | `/profile/certifications` | `GET/POST/PATCH/DELETE /profile/certifications` | List + create + remove | **No** | Yes | `['profile','certifications']` |
| 7 | Academic achievements | `profile/achievements.tsx` | `/profile/achievements` | `GET/POST/PATCH/DELETE /profile/achievements` | List + create + remove | **No** | Yes | `['profile','achievements']` |
| 8 | Awards and honors | — | — | No backend | Not implemented | — | — | — |
| 9 | Research interests | `profile/edit.tsx` | `/profile/edit` | `PATCH /profile` | Update via interests array | No dedicated UI | N/A | `['profile']` |
| 10 | Portfolio links / Social profiles | Aggregate `links: LinkRead[]` | — | `GET /profile` returns links; no CRUD UI | Read only | — | — | `['profile']` |

---

## 3. Sections with NO backend support (documented as honest absences)

- **Awards and honors** — no model, no endpoint, no UI. Never fake it.
- **Languages** — no model, no endpoint.
- **Cover image** — no `cover_url` field on `IdentityRead`; no `PUT /users/me/photo?kind=cover`. Token-blue band only.

---

## 4. Per-section detail

### 4.1 Basic information — `profile/edit.tsx`

**Existing screen:** Real, working. Edits account name (`PATCH /users/me`) and profile identity fields (`PATCH /profile`).

**Existing API:** `updateMe(body: UserUpdate)` → `PATCH /users/me`; `updateIdentity(body: ProfileIdentityUpdate)` → `PATCH /profile`.

**Existing backend support:** Yes — both endpoints exist.

**Existing CRUD:** Read (seeded from `GET /profile`), update name + headline + summary + location + interests.

**Missing operations:** None for supported fields.

**Validation rules:**
- Name: min 1, max 200, trimmed
- Headline: ≤200 chars; Summary: ≤4000; Location: ≤160; Interests: ≤20 × ≤80 chars
- Email/username changes additionally require `current_password`

**Cache dependencies:** Invalidates `queryKeys.me` and `queryKeys.profile`. **BUG:** does NOT invalidate `postsRoot`, `myPosts`, `postComments`, `publicProfile`, `connectionsRoot`, `avatarDependent`.

---

### 4.2 Education — `profile/education.tsx`

**Existing screen:** Real, working via `SectionEditor`. List + add + remove (with confirmation).

**Existing API:** `educationApi` = `sectionApi('education')` → `GET/POST/PATCH/DELETE /profile/education`.

**Existing CRUD:** List, create, remove. **Missing: inline edit (PATCH).**

**Validation rules:** `institution` required (min_length=1). All other fields optional, sent as `null` when empty.

**Cache dependencies:** `queryKeys.education` + `queryKeys.profile` invalidated on mutation.

---

### 4.3 Work experience — `profile/experience.tsx`

**Existing screen:** Real, working via `SectionEditor`. List + add + remove.

**Existing API:** `experienceApi` = `sectionApi('experience')`.

**Existing CRUD:** List, create, remove. **Missing: inline edit.**

**Validation rules:** `title` + `company_name` required. Location/work_mode optional.

**Cache dependencies:** `queryKeys.experience` + `queryKeys.profile`.

---

### 4.4 Skills — `profile/skills.tsx`

**Existing screen:** Real, working. List + remove + catalogue add (`AddSkillPanel`). Edit level/years exists via API (`updateSkill`) but **no UI** for it.

**Existing API:** `fetchMySkills`, `addSkill`, `updateSkill`, `removeSkill`, `searchSkillCatalog`.

**Existing backend support:** Yes — unique (user_id, skill_id); duplicate returns 409.

**Existing CRUD:** List, create (catalogue only), remove, update (API only, no UI).

**Missing operations:** Edit skill level/years UI; duplicate prevention UX.

**Validation rules:** skill_id from catalogue; level ∈ {beginner, intermediate, advanced, expert}; years optional number.

**Cache dependencies:** `queryKeys.mySkills` + `queryKeys.profile`.

---

### 4.5 Projects — `profile/projects.tsx`

**Existing screen:** Real, working via `SectionEditor`. List + add + remove.

**Existing API:** `projectsApi` = `sectionApi('projects')`.

**Existing CRUD:** List, create, remove. **Missing: inline edit.**

**Validation rules:** title required. `source_url`/`live_url` validated as http(s) server-side but not offered in UI.

**Cache dependencies:** `queryKeys.projects` + `queryKeys.profile`.

---

### 4.6 Certifications — `profile/certifications.tsx`

**Existing screen:** Real, working via `SectionEditor`. List + add + remove.

**Existing API:** `certificationsApi` = `sectionApi('certifications')`.

**Existing CRUD:** List, create, remove. **Missing: inline edit.**

---

## 5. Identity consistency — the critical bug

**Root cause:** `edit.tsx` (`updateName` mutation) on success invalidates only:
- `queryKeys.me` (`['users','me']`)
- `queryKeys.profile` (`['profile']`)

It does **not** invalidate:
- `queryKeys.postsRoot` (`['posts']`) — community feed
- `queryKeys.myPosts` (`['posts','mine']`) — own published posts
- `queryKeys.postComments(postId)` (`['posts', id, 'comments']`) — comments
- `queryKeys.publicProfile(publicId)` (`['users','public', publicId]`) — public view
- `queryKeys.connectionsRoot` (`['connections']`) — connection rows carry `user` summaries with `name`
- `queryKeys.avatarDependent` (`['users']`) — avatar surfaces

`staleTime` is 30s, so cached feed/comments keep rendering the stale author name.

**Fix (Part 4):** After any identity change (name, photo, username, headline), invalidate all identity-dependent prefixes plus `postsRoot`, `myPosts`, `postComments`, `publicProfile`, `connectionsRoot`.

---

## 6. Account settings — `settings.tsx`

**Existing screen:** Real, working. Privacy (`GET`/`PUT /profile/privacy`) + sign out only.

**Existing API:** `fetchPrivacy`, `replacePrivacy`.

**Missing (endpoints exist, no UI):**
- Change password — `POST /users/me/password` (`changePassword` in `users.ts`)
- Email management — `PATCH /users/me` with `current_password`
- Phone management — `PATCH /users/me` (no password required)
- Session management — no backend revocation list (document 60-minute token window)
- Logout — exists via `useAuth().logout()`
- Account deactivation — `POST /users/me/deactivate` (`deactivateAccount` in `users.ts`)
- Account deletion — `DELETE /users/me` (`deleteAccount` in `users.ts`)

**Security rule:** Password changes and email/username changes require `current_password`. Never store passwords or tokens in ordinary app storage (token is in `expo-secure-store`).

---

## 7. Profile photo management

**Existing infrastructure:** `useProfilePhotoChange.ts` — pick → upload → reconcile → invalidate. `uploadProfilePhoto` → `PUT /users/me/photo`; `deleteProfilePhoto` → `DELETE /users/me/photo`. `invalidateAfterAvatarChange` covers `avatarDependent`, `profile`, `posts`, `connectionsRoot`, `stories`, `onboarding`.

**Cover image:** No backend endpoint. Honest absence — token-blue band only.

**Upload progress:** Real byte progress via `expo-file-system` native task / XHR on web.

**Image validation:** `MAX_PHOTO_BYTES = 5MB` in picker; server validates MIME type.

**Authenticated media loading:** `authenticatedImageSource` + `Avatar` component attach bearer token.

---

## 8. Cache dependencies summary (React Query keys)

| Key | Covers | Invalidated by |
|-----|--------|----------------|
| `['profile']` | Aggregate + all sections | edit, section mutations, privacy |
| `['users','me']` | Account identity | name change, photo change |
| `['profile','education']` | Education list | education CRUD |
| `['profile','experience']` | Experience list | experience CRUD |
| `['profile','projects']` | Projects list | projects CRUD |
| `['profile','certifications']` | Certifications list | certifications CRUD |
| `['profile','achievements']` | Achievements list | achievements CRUD |
| `['profile','skills']` | Skills list | skills CRUD |
| `['posts']` | Feed + own posts | identity change, post publish |
| `['posts','mine']` | Own posts | identity change, post publish |
| `['posts', id, 'comments']` | Post comments | identity change |
| `['users','public', id]` | Public profile | identity change |
| `['connections']` | Connections | identity change |
| `['users']` (avatarDependent) | All avatar surfaces | photo change |

---

## 9. Missing backend capabilities (documented, not faked)

| Capability | Status | Action |
|------------|--------|--------|
| Cover image upload | No endpoint | Document honest absence |
| Verification badges | `verified` hard-coded false | No badge rendered |
| Awards and honors domain | No model/endpoint | Do not implement |
| Languages domain | No model/endpoint | Do not implement |
| Inline section edit (PATCH UI) | API exists, no UI | Implement in Part 2 |
| Password/email/phone/deletion UI | Endpoints exist, no UI | Implement in Part 5 |
| Links/social profiles CRUD | Model exists, no CRUD UI | Document as read-only |
| Backend test suite | Only `conftest.py` | Frontend tests cover API client |

---

## 10. Baseline test results (pre-change)

| Command | Result |
|---------|--------|
| `npx tsc --noEmit` | EXIT 0 |
| `npx expo lint src` | EXIT 0 |
| `node ./scripts/run-vitest.mjs` | 21 failed / 55 passed / 2 skipped (78 files); 112 failed / 1080 passed / 59 skipped (1251 tests). All pre-existing failures in `storyViewerWiring`, `peopleSearchWiring`, `messageIsolation`, `routeTree`. |

---

## 11. Implementation sequence for Stage 37C

1. **Part 2** — Add inline edit (PATCH) to education, experience, projects, certifications, achievements screens
2. **Part 4** — Fix `edit.tsx` identity invalidation (posts, comments, public profile, connections)
3. **Part 5** — Add password change, email/phone, deactivation, deletion to settings
4. **Part 7** — Quality improvements (empty states, skeletons, responsive layouts, accessibility)
5. **Part 8** — Three quality reviews
6. **Part 9** — Automated verification
7. **Part 10** — Completion report


**Validation rules:** title + issuer required; dates ISO format; verification_url http(s).

**Cache dependencies:** `queryKeys.certifications` + `queryKeys.profile`.

---

### 4.7 Academic achievements — `profile/achievements.tsx`

**Existing screen:** Real, working via `SectionEditor`. List + add + remove.

**Existing API:** `achievementsApi` = `sectionApi('achievements')`.

**Existing backend support:** Yes — category from closed set {competition, award, academic, hackathon, publication, leadership}.

**Existing CRUD:** List, create, remove. **Missing: inline edit.**

**Validation rules:** title required; category from closed set; date ISO.

**Cache dependencies:** `queryKeys.achievements` + `queryKeys.profile`.

