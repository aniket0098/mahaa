# PHASE 23 — MAHAJOB PROFILE SECTION DEEP UI AUDIT AND ROOT-CAUSE REPORT

**Status:** Audit complete — implementation plan ready for Phase 24 authorization  
**Scope:** Profile screen layout distortion (Achievements & Certificates vertical expansion)  
**Mode:** AUDIT ONLY — no source code modified

---

## 1. Executive Summary

The Profile screen in the MAHAJOB Android application exhibits vertical distortion in the Achievements & Certificates gallery section. Cards in this section appear excessively tall, pushing subsequent sections (Career Preferences, Posts & Activity, Completeness, Account) down or off-screen. The dashboard and other application sections are unaffected.

**Most likely root cause:** A horizontal `ScrollView` is nested inside the main page's vertical `ScrollView` in `AchievementsSection` (`src/features/profile/ProfileGallery.tsx`). This nested-scroller pattern does not give the inner horizontal ScrollView a bounded height on Android, causing content measurement to expand vertically. Compounding this, `galleryCard` has `width: 220` but no `height` or `maxHeight` ceiling, so there is no safety net limiting card height.

**Data layer:** Verified correct — the `/profile` aggregate endpoint returns `certifications` and `achievements` as plain arrays; `buildGallery()` maps them correctly; no duplication, null-handling, or structural mismatch found.

**OTA assessment:** The installed app cannot receive an OTA update for this fix. `app.json` has no `updates` block, `eas.json` has no `update`/`channels` configuration, and `runtimeVersion` is unset. A new APK build would be required.

---

## 2. Repository State

| Item | Value |
|------|-------|
| Working directory | `C:\mahaa` |
| Git branch | `main` (up to date with `origin/main`) |
| HEAD commit | `c180324d38b1351a0eccd12ae2862494e83863e7` |
| Recent HEAD message | `feat: improve main people search suggestions and connection requests` |
| Working-tree modifications | 30+ files modified — **none are profile-related** |
| Uncommitted profile changes | None |
| Expo SDK | `~57.0.25` |
| React Native | `0.86.3` |
| React | `19.2.3` |
| Package manager | `package-lock.json` present (npm); no `bun.lock` |
| Route tree | Candidate profile at `/profile`; detail sections under `/profile/*` all declared in `src/config/navConfig.ts` |

## 3. Profile Component Hierarchy

```
Screen (scrollable={false}, flush)
  └─ ScrollView (main, vertical; style=styles.root; contentContainerStyle paddingBottom)
       └─ View (style=styles.page; gap: spacing.xl)
            ├─ ProfileHeader
            │   ├─ Cover band (height: 132)
            │   ├─ Avatar + edit pencil
            │   ├─ Name / headline / meta lines
            │   └─ Edit + Share buttons
            ├─ Share error banner (conditional)
            ├─ View (style=[styles.padded, styles.stack]; gap: spacing.lg)
            │   ├─ StatRow (3 stat columns: posts, projects, skills)
            │   ├─ ActivityStatsGrid (6 two-column cards)
            │   ├─ AboutSection
            │   ├─ JourneySection
            │   ├─ SkillsSection
            │   ├─ EducationSection
            │   ├─ ExperienceSection
            │   ├─ ProjectsSection (two-column project grid)
            │   ├─ AchievementsSection  ← AFFECTED
            │   │   └─ SectionCard (Card, gap: spacing.md)
            │   │       ├─ SectionHeader (title + Add button)
            │   │       └─ ScrollView (horizontal) ← NESTED inside vertical ScrollView
            │   │           └─ GalleryCard[] (width: 220 each)
            │   │               └─ Card (padded: 16, width: 220, gap: spacing.sm)
            │   │                   ├─ View galleryThumb (height: 96, width: 100%)
            │   │                   │   └─ AppIcon (size: 34)
            │   │                   ├─ View galleryBody (gap: 2)
            │   │                   │   ├─ AppText title (numberOfLines: 2)
            │   │                   │   ├─ AppText issuer (numberOfLines: 1)
            │   │                   │   ├─ AppText date (numberOfLines: 1)
            │   │                   │   └─ AppText detail (numberOfLines: 2)
            │   │                   └─ Button Verify (ghost, conditional on verificationUrl)
            │   └─ CareerPreferencesSection
            ├─ View (anchor: posts) → OwnPostsSection
            └─ View (anchor: completeness)
                 ├─ Card (ProgressMeter — server-derived completeness %)
                 ├─ Card (Account: Notifications, Settings buttons)
                 └─ Button (Refresh)
```

**Navigation structure:** The profile screen is a tab in `(candidate)` shell. Detail section screens (skills, education, experience, projects, certifications, achievements, preferences, edit) are declared with `href: null` in the tab navigator — they are navigable but not tab items.

## 4. Affected Source Files

### Primary (directly involved in the distortion)

| File | Role |
|------|------|
| `src/features/profile/ProfileGallery.tsx` | Renders `AchievementsSection` with nested horizontal `ScrollView` + `GalleryCard` components |
| `src/features/profile/profileStyles.ts` | Defines `galleryCard` (`width: 220`, no height), `galleryThumb` (`height: 96`), `galleryBody`, `gallery` |
| `src/app/(candidate)/profile.tsx` | Main profile screen; hosts the outer vertical `ScrollView` and assembles all sections |

### Supporting (data flow, types, primitives)

| File | Role |
|------|------|
| `src/features/profile/profileModel.ts` | `buildGallery()` maps certifications + achievements → `GalleryEntry[]` |
| `src/types/profile.ts` | `CertificationRead`, `AchievementRead`, `ProfileAggregate` types |
| `src/api/profile.ts` | `fetchProfile()`, `certificationsApi`, `achievementsApi` |
| `src/components/ui/Card.tsx` | `Card` primitive — default `padded: true` adds `padding: 16` |
| `src/components/ui/AppText.tsx` | `AppText` primitive — supports `numberOfLines` prop |
| `src/components/ui/Screen.tsx` | `Screen` page shell — scrollable by default |

### Related but not distorted (for context)

| File | Role |
|------|------|
| `src/app/(candidate)/profile/achievements.tsx` | Achievements editor screen (separate route, not in main scroll) |
| `src/app/(candidate)/profile/certifications.tsx` | Certificates editor screen (separate route, not in main scroll) |
| `src/features/profile/ProfileSections.tsx` | About, Journey, Skills sections |
| `src/features/profile/ProfileTimeline.tsx` | Education, Experience, Projects sections |
| `src/features/profile/OwnPostsSection.tsx` | Posts & Activity section |
| `src/features/profile/ProfileHeader.tsx` | Profile header / cover / avatar |
| `src/features/profile/ProfileStats.tsx` | Activity stats grid |
| `src/api/client.ts` | Centralized API client (single `fetch` wrapper) |

## 5. Detailed Layout Investigation

### 5.1 Flexbox and Sizing

**Finding — SUSPECTED:** `galleryCard` has `width: 220` but no `height` or `maxHeight`.

```tsx
// profileStyles.ts lines 377-381
galleryCard: {
  gap: spacing.sm,
  width: 220,
  ...elevation.sm,
},
```

The card's height is entirely content-determined. Content includes `galleryThumb` (fixed `height: 96`) and text elements with `numberOfLines` constraints. On a properly functioning layout each card should be ~240px tall. However, with **no `maxHeight` ceiling**, any text-rendering anomaly (font scaling, long unbroken words, Android-specific text measurement) can cause unbounded vertical growth.

**Finding — CONFIRMED:** `galleryBody` View has `gap: 2` but no `flex: 1`, `flexShrink`, or height constraints. It grows to fit its text content.

**Finding — CONFIRMED:** The `Card` component applies `padding: 16` (default `padded: true`) on the same View carrying `width: 220`. This narrows the content area to ~188px but does not cause vertical expansion itself.

### 5.2 ScrollView and FlatList

**Finding — MOST LIKELY ROOT CAUSE:** Nested horizontal `ScrollView` inside vertical `ScrollView`.

```tsx
// ProfileGallery.tsx lines 56-64
<ScrollView
  horizontal
  showsHorizontalScrollIndicator={false}
  contentContainerStyle={styles.gallery}
  accessibilityLabel="Certificates and achievements">
  {entries.map((entry) => (
    <GalleryCard key={entry.id} entry={entry} onOpenLink={onOpenLink} />
  ))}
</ScrollView>
```

This horizontal ScrollView is a child of `SectionCard` → `Card` → `View` inside the main page's vertical `ScrollView` (`profile.tsx` line 190).

**Known React Native issue:** A horizontal `ScrollView` nested inside a vertical `ScrollView` does not receive a bounded height from the parent. On Android, this can cause:
1. The inner ScrollView's content size to be measured incorrectly
2. Child views (GalleryCards) to expand vertically beyond their natural content height
3. Gesture conflicts between the two scrollers
4. The entire section to consume excessive vertical space, pushing content below off-screen

The `contentContainerStyle={styles.gallery}` only sets `gap: spacing.sm` — no `height`, `maxHeight`, or `alignItems` constraint.

**No FlatList is used** — the gallery uses a plain `ScrollView` with `.map()`, so virtualization is not a factor.

### 5.3 Achievement and Certificate Cards

**Finding — SUSPECTED:** Text truncation may not fully constrain height on Android.

All text elements use `numberOfLines`:
- `galleryTitle`: `numberOfLines={2}` (small variant, 13px, lineHeight 18)
- `galleryIssuer`: `numberOfLines={1}` (caption, 12px, lineHeight 16)
- `galleryDate`: `numberOfLines={1}` (caption)
- `galleryDate` (detail): `numberOfLines={2}` (caption)

On Android, `numberOfLines` with `ellipsizeMode` (default 'tail') should truncate. However, if a long unbroken string (e.g., a URL or credential ID) exceeds the card width, it may force additional lines or cause layout measurement issues.

**Finding — NOT AN ISSUE:** Image dimensions — no images are used in gallery cards; an `AppIcon` (size 34) inside `galleryThumb` (height 96). No `expo-image` component with unbounded dimensions.

**Finding — NOT AN ISSUE:** Padding/margins are consistent with design tokens (spacing scale).

### 5.4 Data and Rendering

**Finding — PASS:** API response structure matches frontend types.

`ProfileAggregate` (backend `schemas/profile.py` lines 694-712) returns:
- `certifications: list[CertificationRead]` — matches `CertificationRead` in `src/types/profile.ts`
- `achievements: list[AchievementRead]` — matches `AchievementRead` in `src/types/profile.ts`

**Finding — PASS:** `buildGallery()` maps correctly (profileModel.ts lines 347-372):
- Certifications: title, issuer, date (via `credentialDate`), detail (credential_id), verificationUrl
- Achievements: title, category (as issuer slot), date (via `formatRecordDate`), detail (description), verificationUrl: null

**Finding — PASS:** No duplicate rendering — each entry mapped once via `.map()`, keys use `entry.id`.

**Finding — PASS:** Null/undefined handling — `issuer`, `date`, `detail`, `verificationUrl` are all conditionally rendered (`? : null`).

**Finding — PASS:** Empty state handled — `SectionEmpty` rendered when `entries.length === 0`.

### 5.5 Responsive Android Layout

**Finding — SUSPECTED:** No responsive width adaptation for `galleryCard`.

`galleryCard` has fixed `width: 220`. On a 360px-wide phone (minus 32px page padding = 328px content width), only one card fits per row with horizontal scrolling. On larger screens, more cards fit but the fixed width doesn't adapt. This is a design choice, not a distortion cause.

**Finding — NOT AN ISSUE:** Safe-area handling — `Screen` component handles insets; profile screen uses `Screen(scrollable={false}, flush)` with manual `paddingBottom` in `contentContainerStyle`.

**Finding — NOT AN ISSUE:** Font scaling — no evidence of font-scale-related distortion.

### 5.6 Recent Code Changes

**Finding — PASS:** No recent changes to profile-related files.

Git `diff --name-only HEAD` shows no modifications to:
- `src/features/profile/*`
- `src/app/(candidate)/profile.tsx`
- `src/api/profile.ts`
- `src/types/profile.ts`

Git log for profile files shows last changes at `f090d79` ("learn section or other") — not a profile-specific change. The distortion is pre-existing in the codebase, not introduced by a recent commit.

## 6. API and Data Investigation

### Data Flow Trace

```
Backend GET /profile (backend/app/api/v1/endpoints/profile.py:76)
  → svc.build_aggregate(session, current_user)
  → ProfileAggregate { identity, privacy, completeness, education, experience,
                       projects, certifications, achievements, links, skills,
                       preferences }
  → HTTP JSON response
  → src/api/profile.ts:40 fetchProfile() → apiClient.get<ProfileAggregate>('/profile')
  → TanStack Query useQuery({ queryKey: queryKeys.profile, queryFn: fetchProfile })
  → profile.data passed to CandidateProfileScreen (profile.tsx:171)
  → data.achievements + data.certifications passed to AchievementsSection
  → buildGallery(certifications, achievements) → GalleryEntry[]
  → GalleryCard components rendered in horizontal ScrollView
```

### Verification Results

| Check | Status | Detail |
|-------|--------|--------|
| Profile endpoint exists | PASS | `GET /profile` declared in `router.py:71` with `response_model=ProfileAggregate` |
| Achievements response structure | PASS | `AchievementRead` in `schemas/profile.py:668`; matches `src/types/profile.ts:141` |
| Certificates response structure | PASS | `CertificationRead` in `schemas/profile.py:630`; matches `src/types/profile.ts:95` |
| Loading state | PASS | `profile.isPending` → skeleton cards (profile.tsx:147-155) |
| Error state | PASS | `profile.isError` → StatusBanner with retry (profile.tsx:157-169) |
| Empty state | PASS | `SectionEmpty` when no entries (ProfileGallery.tsx:48-53) |
| Null handling | PASS | All optional fields conditionally rendered |
| Pagination on aggregate | PASS (N/A) | Aggregate returns full arrays; per-section endpoints page but aren't used on main screen |
| Data duplication | PASS | `buildGallery()` maps each array entry once; no duplication logic |
| Backend-frontend type parity | PASS | `src/types/profile.ts` comment states "mirrors apps/api/app/schemas/profile.py" |

**Conclusion:** The problem originates from layout styling, not from incorrect data.

## 7. Confirmed Root Cause or Unresolved Hypotheses

### Confirmed structural issues

1. **Nested horizontal ScrollView inside vertical ScrollView** (`ProfileGallery.tsx:56-64` inside `profile.tsx:190-348`): The inner horizontal `ScrollView` does not receive a bounded height from the parent vertical `ScrollView`. This is the primary suspect for vertical expansion on Android.

2. **No height ceiling on `galleryCard`** (`profileStyles.ts:377-381`): `width: 220` is set but no `height`, `maxHeight`, or `flexShrink`. Without an explicit ceiling, content measurement anomalies can cause unbounded vertical growth.

### Hypotheses (not yet proven, no device access for visual verification)

| Hypothesis | Likelihood | Evidence |
|------------|------------|----------|
| H1: Nested ScrollViews cause inner ScrollView to expand vertically on Android | HIGH | Known React Native anti-pattern; matches symptom of "boxes extending downward" |
| H2: Missing `maxHeight` on `galleryCard` allows content to overflow vertically | MEDIUM | No height ceiling exists; text with `numberOfLines` should constrain but Android font scaling could exceed |
| H3: Long unbroken text (credential_id, title) forces card taller | LOW | All text has `numberOfLines`; but unbroken strings can defeat truncation on Android |
| H4: Data returns too many entries causing horizontal overflow that renders as vertical | LOW | Entries would extend horizontally in a working horizontal ScrollView; only appears vertical if the scroll is broken |

**Overall assessment:** H1 + H2 combined are the most probable root cause. The nested ScrollView prevents proper height constraint, and the missing `maxHeight` provides no fallback.

## 8. Test Results

| Check | Status | Detail |
|-------|--------|--------|
| TypeScript typecheck (`tsc --noEmit`) | BLOCKED | Node.js / npm / bun not available in this environment |
| Vitest unit tests | BLOCKED | Same — runtime unavailable |
| ESLint on profile files | BLOCKED | Same |
| Existing lint output (`lint_out.txt`) | PASS (indirect) | No profile-related errors or warnings in the latest lint run; the 2 errors are in `queryKeys.ts` and `learn/courses.tsx`, unrelated to profile |

**Note:** The repo has `profileModel.test.ts` (12KB) and `profileHeader.test.ts` (8.4KB) covering profile model logic, but neither tests layout or rendering. No layout/snapshot tests exist for the profile screen.

## 9. Visual Verification Status

**BLOCKED** — No device, emulator, or screenshot inspection capability available in this environment.

Existing screenshot files in the repo (`screenshot_current.png`, `screenshot_fresh.png`, `device_screen1.png`, `device_screen2.png`, `_p13_profile.png`, `_p13_profile_fixed.png`, `_p13_profile_raw.png`) cannot be viewed or analyzed by this agent. No claims about the visual appearance of the rendered screen can be made from direct observation.

## 10. Prioritized Fix Plan

| # | Issue | Root Cause | Affected File | Proposed Correction | Risk |
|---|-------|-----------|---------------|---------------------|------|
| 1 | Nested horizontal ScrollView inside vertical ScrollView causes vertical expansion on Android | `ScrollView horizontal` nested in main page `ScrollView` | `src/features/profile/ProfileGallery.tsx` | Replace horizontal `ScrollView` with a bounded-height container (e.g., `View` with `flexDirection: 'row'` + `flexWrap: 'wrap'`, or a `FlatList` with `horizontal` and explicit `contentContainerStyle` height) | LOW — changes container only, not data or navigation |
| 2 | No height ceiling on `galleryCard` allows unbounded vertical growth | `galleryCard` has `width: 220` but no `height`/`maxHeight` | `src/features/profile/profileStyles.ts` | Add `maxHeight` (e.g., ~280px based on content budget: thumb 96 + text ~80 + padding ~32 + buffer) or explicit `height` | LOW — cosmetic only |
| 3 | `galleryBody` View has no `flexShrink` protection | Missing `flexShrink: 1` on body container | `src/features/profile/profileStyles.ts` | Add `flexShrink: 1` to `galleryBody` | LOW |
| 4 | Verify `numberOfLines` truncation works on Android for long text | Text may not truncate on long unbroken strings | `src/features/profile/ProfileGallery.tsx` | Add `ellipsizeMode="tail"` explicitly to `AppText` usages where `numberOfLines` is set | LOW |
| 5 | Responsive card width | Fixed `width: 220` doesn't adapt to screen width | `src/features/profile/profileStyles.ts` | Consider `flexBasis` / percentage width instead of fixed 220 | MEDIUM — could change gallery layout on different screens |

**Fix goals:**
1. Correct profile section ordering (Achievements/Certificates no longer push other sections down)
2. Properly sized Achievement cards (bounded height)
3. Properly sized Certificate cards (bounded height)
4. Consistent spacing and alignment
5. Responsive card widths
6. No unexpected vertical expansion
7. Correct handling of long text
8. Correct image dimensions (N/A — icons only, already fixed)
9. Proper loading, empty, and error states (already correct — no change needed)
10. Smooth scrolling through entire Profile section
11. No overlap or clipping
12. No regression in other application sections

## 11. Expected Files to Change (Phase 24)

| File | Expected Change |
|------|----------------|
| `src/features/profile/ProfileGallery.tsx` | Replace nested horizontal `ScrollView` with bounded container; add `ellipsizeMode` to text |
| `src/features/profile/profileStyles.ts` | Add `maxHeight`/`height` to `galleryCard`; add `flexShrink` to `galleryBody` |

No other files expected to change. Navigation, API, data models, and other profile sections are unaffected.

## 12. Regression Risks

| Risk Area | Level | Mitigation |
|-----------|-------|------------|
| Gallery no longer scrolls horizontally on narrow screens | LOW | Ensure replacement container supports horizontal scrolling or wrapping |
| Cards look different height on different screen densities | LOW | Use token-based spacing, not raw pixels |
| `numberOfLines` + `ellipsizeMode` changes text appearance | LOW | Test with long titles/descriptions |
| Other profile sections affected by container change | LOW | Change is isolated to `AchievementsSection` |
| Horizontal scroll gesture conflicts resolved | LOW | Removing nested ScrollView eliminates the conflict |
| Dashboard and other tabs unaffected | PASS | Profile screen changes are isolated to `(candidate)/profile` tab |

## 13. OTA Compatibility Assessment

| Configuration | Present? | Value |
|--------------|----------|-------|
| `app.json` `expo.updates` block | NO | No `updates` configuration |
| `eas.json` `update` block | NO | Only `build` and `submit` blocks |
| `runtimeVersion` | NO | Not set in `app.json` or `eas.json` |
| Update channel | NO | No channel configured |
| EAS update scripts | NO | No `eas update` or OTA-related scripts in `package.json` |

**Conclusion:** The Profile UI fix **cannot** reach an installed application through OTA. The app would require:
1. A new Android APK build (via `eas build --platform android` or `expo run:android`)
2. Reinstallation by users

A GitHub source push alone does not update an installed application. Backend deployment is irrelevant (the fix is frontend-only).

To enable OTA in the future, `app.json` would need an `updates` block with `url`, `channel`, and `runtimeVersion`, and `eas.json` would need an `update` configuration.

## 14. Final Recommendation

**Proceed to Phase 24 implementation** with the prioritized fix plan above. The root cause is identified with high confidence (nested horizontal ScrollView inside vertical ScrollView, compounded by missing height ceiling on gallery cards). The fix is isolated to two files, carries low regression risk, and does not affect the dashboard or any other application section.

**Do not attempt OTA deployment** — the installed app cannot receive JavaScript updates without proper `updates` configuration. A new APK build will be required.

**Before implementation:** Obtain visual confirmation (screenshot or device testing) to verify the distortion and validate the fix. The `routeTree.test.ts` referenced in AGENTS.md and `navConfig.ts` does not exist on disk — verify test infrastructure before relying on it.

---

**Report generated:** 2026-12-20  
**Auditor:** Cline (AI coding agent)  
**Next step:** Phase 24 implementation upon authorization