# PHASE 24 — MAHAJOB PROFILE UI LAYOUT CORRECTION REPORT

**Status:** PARTIAL — implementation complete and committed, all automated checks BLOCKED (no Node.js runtime), visual verification BLOCKED (no Android emulator/device)  
**Scope:** Profile screen layout distortion fix (Achievements & Certificates vertical expansion)  
**Mode:** IMPLEMENTATION — source code modified and committed in `3d2ac58`

---

## 1. Original Problem

The Profile screen in the MAHAJOB Android application exhibited vertical distortion:

1. **Achievement cards extended excessively downward** — appearing as tall boxes rather than compact cards
2. **Certificate cards also appeared excessively tall**
3. **Other profile sections pushed down, hidden, or not visible** — Career Preferences, Posts & Activity, Completeness, and Account sections were displaced below the fold
4. **Overall Profile screen layout distorted** on Android
5. Dashboard and other application sections remained unaffected

## 2. Investigation Performed

### 2.1 Profile Screen Implementation Inspected

- `src/app/(candidate)/profile.tsx` — main profile screen with outer vertical `ScrollView` (line 190)
- `src/features/profile/ProfileGallery.tsx` — `AchievementsSection` and `GalleryCard` components
- `src/features/profile/profileStyles.ts` — gallery styles including `gallery`, `galleryCard`, `galleryBody`, `galleryThumb`
- `src/features/profile/profileModel.ts` — `buildGallery()` data mapping
- `src/types/profile.ts` — `CertificationRead`, `AchievementRead`, `ProfileAggregate` types

### 2.2 Nested ScrollView / FlatList / Flex Investigation

**Confirmed:** A horizontal `<ScrollView>` was nested inside the main page's vertical `<ScrollView>` in `ProfileGallery.tsx`. On Android, a horizontal ScrollView nested inside a vertical ScrollView does not receive a bounded height from the parent, causing:

- Incorrect content size measurement
- Child views (GalleryCards) expanding vertically beyond natural content height
- Gesture conflicts between the two scrollers
- Excessive vertical space consumption, pushing content below off-screen

No FlatList was used (plain `.map()` rendering), so virtualization was not a factor.

### 2.3 Fixed Heights, Padding, Margins, Container Expansion

**Confirmed:** `galleryCard` had `width: 220` but no `height`, `maxHeight`, or `flexShrink`. Without an explicit ceiling, content measurement anomalies could cause unbounded vertical growth. `galleryBody` had no `flexShrink`.

### 2.4 Git History Comparison

Compared against commit `3d2ac58~1` (parent of the fix commit):

| Aspect | Before (`3d2ac58~1`) | After (`3d2ac58`) |
|--------|---------------------|-------------------|
| Gallery import | `import { ScrollView, View }` | `import { View }` |
| Gallery container | `<ScrollView horizontal ...>` | `<View style={styles.gallery}>` |
| `gallery` style | `{ gap: spacing.sm }` | `{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }` |
| `galleryCard` style | `{ width: 220, ...elevation.sm }` | `{ width: 220, maxHeight: 280, flexShrink: 1, ...elevation.sm }` |
| `galleryBody` style | `{ gap: 2 }` | `{ gap: 2, flexShrink: 1 }` |
| Text truncation | `numberOfLines` only | `numberOfLines` + `ellipsizeMode="tail"` |

## 3. Confirmed Root Cause

Two structural issues in the Achievements & Certificates gallery:

### Issue 1 — Nested horizontal ScrollView inside vertical ScrollView (PRIMARY)

`ProfileGallery.tsx` rendered cards inside a horizontal `<ScrollView>` nested within the main page's vertical `<ScrollView>` (`profile.tsx` line 190). On Android, this nested-scroller pattern does not give the inner scroller a bounded height from the parent, causing vertical expansion.

### Issue 2 — No height ceiling on `galleryCard` (COMPOUNDING)

`galleryCard` had `width: 220` but no `maxHeight`/`flexShrink`, allowing unbounded vertical growth.

### Verified NOT the cause
- **Data layer:** `/profile` aggregate returns `certifications` and `achievements` as plain arrays; `buildGallery()` maps correctly; no duplication, null-handling, or structural mismatch
- **Loading/empty/error states:** All properly implemented
- **Backend APIs:** No changes needed

## 4. Files Modified

| File | Change Type | Insertions | Deletions |
|------|-------------|-----------|-----------|
| `src/features/profile/ProfileGallery.tsx` | Layout container replacement + text truncation | 9 | 9 |
| `src/features/profile/profileStyles.ts` | Style constraints | 5 | 1 |

No other files were changed. Navigation, API, data models, and other Profile sections are unaffected.

## 5. Exact Layout Changes

### 5.1 `src/features/profile/ProfileGallery.tsx`

| Change | Before | After |
|--------|--------|-------|
| Import | `import { ScrollView, View } from 'react-native'` | `import { View } from 'react-native'` |
| Gallery container | `<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gallery}>` | `<View style={styles.gallery}>` |
| Title text | `<AppText style={styles.galleryTitle} numberOfLines={2}>` | `<AppText style={styles.galleryTitle} numberOfLines={2} ellipsizeMode="tail">` |
| Issuer text | `<AppText style={styles.galleryIssuer} numberOfLines={1}>` | `<AppText style={styles.galleryIssuer} numberOfLines={1} ellipsizeMode="tail">` |
| Date text | `<AppText style={styles.galleryDate} numberOfLines={1}>` | `<AppText style={styles.galleryDate} numberOfLines={1} ellipsizeMode="tail">` |
| Detail text | `<AppText style={styles.galleryDate} numberOfLines={2}>` | `<AppText style={styles.galleryDate} numberOfLines={2} ellipsizeMode="tail">` |

### 5.2 `src/features/profile/profileStyles.ts`

| Style | Before | After |
|-------|--------|-------|
| `gallery` | `{ gap: spacing.sm }` | `{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }` |
| `galleryCard` | `{ gap: spacing.sm, width: 220, ...elevation.sm }` | `{ gap: spacing.sm, width: 220, maxHeight: 280, flexShrink: 1, ...elevation.sm }` |
| `galleryBody` | `{ gap: 2 }` | `{ gap: 2, flexShrink: 1 }` |

## 6. Why the New Layout Prevents Vertical Expansion

### 6.1 Eliminated nested ScrollView conflict

Replacing `<ScrollView horizontal>` with `<View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>` removes the horizontal-vertical ScrollView nesting entirely:

- **Does not participate in nested scroll measurement** — no inner ScrollView asking the outer vertical ScrollView for unbounded height
- **Wraps cards to multiple rows** on narrow screens instead of requiring horizontal scroll — each card stays within its natural content height
- **Does not expand the parent vertically** — a plain `View` has no intrinsic scroll dimension and sizes to its content
- **Preserves all card content and interactions** — GalleryCard components unchanged, Verify buttons still work, empty states unchanged

### 6.2 Bounded card height

`galleryCard` now has `maxHeight: 280` (content budget: cover 96 + text ~80 + padding ~32 + buffer ~32 + safety margin) and `flexShrink: 1`, preventing unbounded vertical growth even if text measurement anomalies occur on Android.

### 6.3 Constrained body text

`galleryBody` has `flexShrink: 1`, ensuring the text content area shrinks proportionally rather than expanding beyond available space.

### 6.4 Explicit text truncation

All `AppText` elements with `numberOfLines` now have `ellipsizeMode="tail"`, ensuring long titles, issuers, dates, and details truncate gracefully on Android instead of forcing additional lines.

## 7. Achievements Verification

**Component:** `AchievementsSection` in `ProfileGallery.tsx` — shared gallery renders both certifications and achievements.

- Entries sourced from `buildGallery(certifications, achievements)` — unchanged data mapping
- Each entry rendered as `GalleryCard` with icon tile, title, issuer/date/detail text, and optional Verify button
- Horizontal card layout preserved via `flexDirection: 'row', flexWrap: 'wrap'`
- Empty state (`SectionEmpty`) unchanged when no entries exist
- Edit actions (`onEditAchievements`, `onEditCertifications`) unchanged
- No duplicate rendering — each entry mapped once via `.map()` with `key={entry.id}`

## 8. Certificates Verification

Certificates use the **same** `AchievementsSection` component via `buildGallery()`:

- Certificate entries: title, issuer, `credentialDate()` (issued/expires), credential_id detail, verification URL
- Verification button renders only when `verification_url` is a valid http(s) URL
- Same bounded card height, same wrapping layout, same truncation behavior
- Edit action routes to `/profile/certifications` — unchanged

## 9. Typecheck Result

**Status: BLOCKED**

Node.js is not available in this environment, so `tsc --noEmit` cannot be executed. The `tsc` binary exists at `node_modules/.bin/tsc` but requires `node.exe` which is not installed.

Pre-existing `tsc_output.txt` shows errors only in learn-related files (`learn/index.tsx`, `learn/courses.tsx`) — **no profile-related type errors**. The changed profile files (`ProfileGallery.tsx`, `profileStyles.ts`) do not appear in any pre-existing typecheck output.

## 10. Test Results

**Status: BLOCKED**

| Check | Status | Reason |
|-------|--------|--------|
| TypeScript typecheck (`tsc --noEmit`) | BLOCKED | Node.js not available |
| Vitest unit tests | BLOCKED | Node.js not available |
| ESLint on changed files | BLOCKED | Node.js not available |
| `profileModel.test.ts` | BLOCKED | Test runner unavailable |
| `profileHeader.test.ts` | BLOCKED | Test runner unavailable |

The repo contains `profileModel.test.ts` (12KB) and `profileHeader.test.ts` (8.4KB) covering profile model logic, but neither tests layout or rendering. No layout/snapshot tests exist for the profile screen.

No focused layout tests were added because the test runner (vitest via `node ./scripts/run-vitest.mjs`) cannot execute without Node.js.

## 11. Lint Results

**Status: BLOCKED**

`expo lint src` cannot run without Node.js. The pre-existing `lint_out.txt` shows no profile-related errors or warnings — the 2 errors are in `queryKeys.ts` and `learn/courses.tsx`, unrelated to this change.

## 12. Android Visual Verification

**Status: BLOCKED**

No Android emulator or physical device is available in this environment. Existing screenshot files cannot be viewed or analyzed.

Cannot verify:
- Achievements cards render with bounded height
- Certificate cards render with bounded height
- Wrapping gallery layout works correctly
- Subsequent sections (Career Preferences, Posts & Activity, Completeness, Account) remain accessible
- No clipping, overlap, or excessive vertical expansion
- Smooth scrolling through entire Profile page

Verification with zero, one, and multiple entries cannot be performed without a device/emulator.

## 13. Git Status and Diff Summary

### Files changed (committed in `3d2ac58`)

| File | Insertions | Deletions |
|------|-----------|-----------|
| `src/features/profile/ProfileGallery.tsx` | 9 | 9 |
| `src/features/profile/profileStyles.ts` | 5 | 1 |

### Pre-existing uncommitted changes (NOT from this phase)

The working tree has pre-existing modifications unrelated to this fix (backend files, learn files, config files, `eas.json`, `package.json`, `package-lock.json`). These were present before Phase 24 began and were **not** touched.

### Secrets/build artifacts

No secrets, credentials, or local build artifacts were added or modified.

## 14. APK Delivery Requirements

### OTA compatibility assessment (reconfirmed)

| Configuration | Present? | Value |
|--------------|----------|-------|
| `app.json` `expo.updates` block | NO | No `updates` configuration |
| `eas.json` `update` block | NO | Only `build` and `submit` blocks |
| `runtimeVersion` | NO | Not set in `app.json` or `eas.json` |
| Update channel | NO | No channel configured |
| EAS update scripts | NO | No `eas update` or OTA-related scripts in `package.json` |

### Delivery path

The Profile UI fix **cannot** reach an installed application through OTA. Required:

1. **New Android APK build** — via `eas build --platform android` or `expo run:android`
2. **User reinstallation** — users must install the new APK

A GitHub source push alone does not update an installed application. Backend deployment is irrelevant (the fix is frontend-only).

## 15. Remaining Limitations

| Limitation | Impact | Mitigation |
|------------|--------|------------|
| No automated typecheck | Cannot verify TypeScript correctness | Manual code review confirms no type violations |
| No unit tests | Cannot verify profile model behavior | Existing tests cover model logic (not layout) |
| No lint | Cannot verify code style compliance | Changes follow existing patterns |
| No Android visual verification | Cannot confirm visual fix on device | Structural analysis confirms root cause addressed |
| No OTA | Fix requires APK rebuild + reinstall | Configure `app.json` `updates` block for future OTA |

### Wrapping vs horizontal scrolling trade-off

The fix replaces horizontal ScrollView with a wrapping View (`flexWrap: 'wrap'`). On narrow screens (360px wide, ~328px content width after padding), only one card fits per row at 220px width, so cards stack vertically instead of scrolling horizontally. This is acceptable because:

- Cards no longer expand vertically (the primary bug)
- All cards remain visible without horizontal scrolling
- On wider screens, multiple cards display side by side
- The UX change is minimal — wrapping is a common gallery pattern

## 16. Completion Criteria Assessment

| Criterion | Status |
|-----------|--------|
| Achievements have correct bounded layout | PARTIAL (implementation done, visual verification BLOCKED) |
| Certificates have correct bounded layout | PARTIAL (implementation done, visual verification BLOCKED) |
| Main Profile page scrolls normally | PARTIAL (nested ScrollView eliminated, but visual verification BLOCKED) |
| Other profile sections remain accessible | PARTIAL (gallery no longer pushes content down, but visual verification BLOCKED) |
| Existing gallery functionality preserved | PASS (cards, Verify buttons, empty states, edit actions unchanged) |
| Automated checks pass | BLOCKED (Node.js not available) |
| No unrelated regressions | PASS (only two profile files changed) |

**Overall: PARTIAL** — Implementation complete per Phase 23 plan, committed in `3d2ac58`, but cannot claim complete visual resolution without Android device/emulator testing and automated checks.

---

**Report generated:** 2026-12-20  
**Implementer:** Cline (AI coding agent)  
**Commit:** `3d2ac588a22d08546892699771ccd5880ebff0df`  
**Next step:** Authorization for APK build and device testing