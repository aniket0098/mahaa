# MAHAJOB — Three-Level Quality Standard

## CHECK 1: Engineering Review

### Purpose
Inspect architecture, types, imports, API contracts, database compatibility, state management, performance and maintainability.

### Checklist
- [ ] **Code Architecture**
  - [ ] Layering respected: routes → features → api → transport
  - [ ] No component calls fetch directly — all API calls go through @/api/
  - [ ] Single HTTP client (apiClient) — no second fetch wrapper
  - [ ] Feature modules in src/features/ never import from src/app/
  - [ ] Route inventory (navConfig.ts) is single source of truth
  - [ ] routeTree.test.ts would pass (screen file ↔ route declaration consistency)

- [ ] **Types & Imports**
  - [ ] No open `any` types that hide defects
  - [ ] No `ts-ignore` or `disabled` checks that bypass real issues

## CHECK 2: Functional & Security Review

### Purpose
Inspect every interaction, validation, data flow, permissions, authentication, ownership, persistence, error state and edge case.

### Checklist

#### Data Flow & Persistence
- [ ] **UI → API → DB → UI round-trip verified**
  - [ ] Write operation (POST/PATCH/DELETE) returns server-confirmed state
  - [ ] Updated state appears in cache via React Query invalidation
  - [ ] UI reflects server state, not local optimistic state (unless explicitly designed)
  - [ ] No data loss on navigation away during async operation

- [ ] **Input Validation**
  - [ ] Frontend validation on form inputs (required fields, pattern matching)
  - [ ] Backend validation always present (never trust client-only validation)
  - [ ] Field-error mapping from server 422 strippped of `body.` prefix
  - [ ] No raw hex values in form submissions or API bodies

## CHECK 3: Design & Experience Review

### Purpose
Inspect design consistency, spacing, responsiveness, accessibility, keyboard handling, empty states, loading states, overflow and navigation.

### Checklist

#### Design Consistency
- [ ] **Color Tokens**
  - [ ] All colors from src/theme/tokens.ts — never raw hex in component code
  - [ ] colors.colorPrimary used for primary actions
  - [ ] colors.colorSuccess for success states
  - [ ] colors.colorWarning / colorDanger for warning/danger
  - [ ] colors.colorTextPrimary/Secondary/ Tertiary for text hierarchies
  - [ ] colors.colorBgPage, colorBgSurface, colorBgMuted for backgrounds

- [ ] **Typography & Spacing**
  - [ ] All text via AppText component (not raw <Text> with raw values)
  - [ ] AppText variant/tone/weight from semantic type scale

## Quality Standard Enforcement

### How Reviews Are Conducted
1. **Engineering Review** — Code review + `npm run typecheck` + `npm test` results
2. **Functional & Security Review** — Feature walkthrough + security checklist verification
3. **Design & Experience Review** — Figma/design token comparison + accessibility check

### Review Requirements for Every Feature/PR
- [ ] **Must pass all three checks** before merge
- [ ] **Automated tests must pass** (`npm test` → 1223+ tests)
- [ ] **Typecheck must pass** (`npm run typecheck` → zero errors)
- [ ] **Lint must pass** (`npm run lint` → no new violations)
- [ ] **No StageScreen for core features** — every route either real or honest notice
- [ ] **Design tokens used** — no raw hex, no hardcoded spacing/colors
- [ ] **Accessibility verified** — at minimum: touch targets, aria labels, color contrast
- [ ] **Error states handled** — loading, empty, success, all have UI
- [ ] **Security reviewed** — auth, privacy, data prevention, device config

### Automated Gates
- `npm run typecheck` — must exit 0
- `npm test` — must pass all 78 test files (1223+ tests, 59 skipped for backend)
- `npm run lint` — must exit 0
- `npx vitest run` — must pass (same as npm test)

### Manual Gates
- StageScreen audit: every `/(candidate)/` and `/(employer)/` route has a real screen or honest StageScreen notice
- Design system compliance: no raw hex in component code, all colors from tokens, all spacing from tokens
- Accessibility basic: touch targets ≥48px, aria labels on interactive elements, color contrast adequate

### Consequences
- **Fail any gate**: Feature/blocked from release until fixed; review cycle repeats
- **Pass all gates**: Feature approved; merged to main; deployed to production or OTA update
  - [ ] Spacing from 4pt scale: xs(4) → sm(8) → md(12) → lg(16) → xl(24) → xxl(32)
  - [ ] pagePadding: 16, cardPadding: 16, rowPaddingY: 12

- [ ] **Radius & Elevation**
  - [ ] Radius: none(0), sm(6), control(10), card(14), dialog(16), sheet(20), full(999)
  - [ ] Elevation: none, sm(shadowOpacity: 0.06, shadowRadius: 2, elevation: 1), md, lg
  - [ ] No raw shadow CSS; all elevation objects from tokens

- [ ] **Touch Targets**
  - [ ] Primary actions ≥ 48px (button minHeight: 48, touchTargetPrimary: 48)
  - [ ] Inline secondary ≥ 44px (searchTrigger, headerAction minWidth/Height: 44)
  - [ ] Input height: 48px
  - [ ] hitSlop: 8 added where appropriate
  - [ ] No hit-or-miss tap targets (every interactive element has adequate target)

- [ ] **Breakpoints**
  - [ ] 360 / 390 / 431 / 768 / 1024 (min-width breakpoints from tokens)
  - [ ] Layout adapts at each breakpoint
  - [ ] No horizontal scrolling on mobile (360px width)
  - [ ] Tablet (768px+) layout differs appropriately from mobile

#### Responsiveness
- [ ] **Mobile-First**
  - [ ] All layouts stack vertically on <360px
  - [ ] Horizontal scroll only where intentionally designed (story row, post card row)
  - [ ] No fixed-width elements that overflow on narrow screens
  - [ ] Sidebar/menu collapses appropriately on narrow screens

- [ ] **Column Alignment**
  - [ ] Form label/input columns align across row
  - [ ] Card content aligns consistently (avatar sizes, text baselines)
  - [ ] Table columns align (if any tables exist)

#### Accessibility
- [ ] **ARIA & Labels**
  - [ ] All interactive elements have accessibleLabel or accessibleRole
  - [ ] Buttons have descriptive aria-labels (not "click here")
  - [ ] Form inputs have accessibilityLabel prop
  - [ ] Skip navigation or logical tab order
  - [ ] Color contrast meets minimum ratios (verified against tokens)
  - [ ] Text size respects user font-size preference (no fixed px that breaks scaling)

- [ ] **Screen Reader Support**
  - [ ] Icon-only buttons have accessibleLabel (e.g., "Open navigation menu")
  - [ ] Banner/error messages have descriptive text for screen readers
  - [ ] Live regions for dynamic content (error messages updating)

- [ ] **Keyboard Navigation**
  - [ ] Tab order logical (follows visual flow)
  - [ ] Escape key closes modals/overlays (if any)
  - [ ] Focus visible on interactive elements (focus ring from tokens: colorFocusRing: blue600)

- [ ] **Motion & Animation**
  - [ ] Animated components use useNativeDriver: true where possible
  - [ ] No auto-playing animations that cannot be paused
  - [ ] Spring/transition durations from motion tokens (instant: 80, fast: 150, normal: 200, slow: 300, max: 400)

#### Empty & Loading States
- [ ] **Loading States**
  - [ ] Skeleton shimmer or placeholder during data fetch
  - [ ] No content rendered before data arrives (except skeleton)
  - [ ] Spinner only for non-critical confirmations (per error handling spec)

- [ ] **Empty States**
  - [ ] Rendered when server returns empty list (not just blank screen)
  - [ ] Descriptive title + explanation + call-to-action
  - [ ] Primary action button or link in empty state (when applicable)
  - [ ] Consistent styling with rest of app (tokens, not custom CSS)

- [ ] **Error States**
  - [ ] Error banner inline with form field, or persistent toast for non-critical
  - [ ] "Retry" action available in error state
  - [ ] Error message from server, not generic "something went wrong"
  - [ ] Success state shown after mutation (re-render with fresh data)

#### Overflow & Navigation
- [ ] **Horizontal Overflow**
  - [ ] No content overflows left/right on mobile (360px width)
  - [ ] Vertical scroll used where content exceeds screen height
  - [ ] Horizontal scroll only where designed (story row, specific UIs)

- [ ] **Navigation**
  - [ ] Every route declared in navConfig.ts
  - [ ] routeTree.test.ts asserts screen file ↔ route consistency
  - [ ] No "Unmatched Route" screens (except honest StageScreen notices)
  - [ ] Tab bar never widened past 5 items to reach a screen
  - [ ] Candidate/employer trees physically disjoint (cross-role bounce)
  - [ ] Public routes outside role trees (entry screens: login, boot, onboarding)

- [ ] **Sidebar/Menu**
  - [ ] Menu toggle (≥44px touch target, circular, muted)
  - [ ] Search expands in-place (pill → input, same row slot)
  - [ ] Bell avatar always visible in header row
  - [ ] Menu morph animation (fade-scale-rotate, no double icon)

### Design & Experience Review Pass/Fail
- **Pass**: All checklist items addressed, design tokens used consistently, accessible, responsive, no overflow, navigation consistent
- **Fail**: Any design token bypass, accessibility violation, overflow, inconsistent navigation, or non-responsive element

- [ ] **Error States**
  - [ ] Loading skeleton shown during data fetch (no spinners without skeleton)
  - [ ] Empty state rendered when server returns empty list (not just "blank")
  - [ ] Error banner/message persistent near failed field (not transient toast for critical errors)
  - [ ] Retry action available on error state (except auth failures which re-prompt)
  - [ ] Error message from server displayed verbatim or reliably mapped

- [ ] **Loading & Empty States**
  - [ ] Loading state on initial mount and refetch
  - [ ] Empty state with call-to-action (not just blank space)
  - [ ] Skeleton shimmer or placeholder while loading
  - [ ] No "flash" of content when loading completes (no layout shift from 0 to data)

- [ ] **Authentication & Authorization**
  - [ ] Session validated on mount via GET /auth/me
  - [ ] 401 during active session clears token and demotes session
  - [ ] Transient failures (network, timeout, 5xx) preserve token and show retry
  - [ ] Logout clears token, unregisters push, clears query cache, stops socket
  - [ ] Cross-role navigation physically blocked (RoleGuard.tsx / role groups)
  - [ ] Public routes list in navConfig.ts PUBLIC_ROUTES; not behind role layouts
  - [ ] Role-specific tabs only show relevant routes (CANDIDATE_TABS/EMPLOYER_TABS/COLLEGE_TABS)

- [ ] **Permissions & Ownership**
  - [ ] Only post author can edit/delete own post/comment
  - [ ] Only connection request sender can cancel it
  - [ ] Only connection participants can accept/decline
  - [ ] Only message sender/edit their own messages
  - [ ] Only profile owner can edit their profile (not public profile viewers)
  - [ ] Only certificate/achievement owner can edit/delete their own
  - [ ] Employer cannot access candidate-only features (and vice versa)
  - [ ] Connection requests to self rejected (or return 404)

- [ ] **Edge Cases**
  - [ ] Network offline handled gracefully (queued requests or graceful degradation)
  - [ ] App background/foreground transition (socket suspends/resumes)
  - [ ] Portrait ↔ landscape handling (if applicable)
  - [ ] Rotation/device resize doesn't lose state
  - [ ] Back button behavior consistent (hardware + software)
  - [ ] Double-tap protection on destructive actions (delete, sign-out)
  - [ ] Form submission double-prevention

#### Security Review
- [ ] **Authentication Security**
  - [ ] Token stored in expo-secure-store (not AsyncStorage)
  - [ ] Session validated on mount (GET /auth/me)
  - [ ] 401 during session → immediate token clearance
  - [ ] Realtime socket token read at connect time (not held persistently)
  - [ ] Sign-out clears token and socket (disconnectForLogout())

- [ ] **Privacy Controls**
  - [ ] profile_visibility options: public | private | connections_only
  - [ ] discoverable: true/false affects search appearance
  - [ ] allow_messages: true/false gates messaging permission
  - [ ] show_email / show_phone respect visibility settings
  - [ ] No mock data in production functionality
  - [ ] Server-derived metrics only (completeness, unread count)

- [ ] **Data Prevention**
  - [ ] No user-enumeration via API (404 for non-existent users consistent)
  - [ ] Message anti-enumeration: non-member gets 403 (indistinguishable from private setting)
  - [ ] Delete/edit of non-ownable resource returns 404 (not 403, to avoid enumeration)
  - [ ] No accidental PII exposure in error messages or request IDs

- [ ] **Device Configuration**
  - [ ] needsDeviceConfiguration flag when API base URL cannot exist on hardware
  - [ ] Emulator address (10.0.2.2) only for emulator, not physical device
  - [ ] LAN override (EXPO_PUBLIC_API_BASE_URL_LAN) only for physical Android
  - [ ] Web override (EXPO_PUBLIC_API_BASE_URL_WEB) only for web

### Functional & Security Review Pass/Fail
- **Pass**: All data flows verified, permissions correct, error states robust, auth verified, privacy controls intact, edge cases handled
- **Fail**: Any broken data flow, permission bypass, missing error state, auth vulnerability, or privacy leak
  - [ ] All imports resolve; no missing dependencies
  - [ ] TypeScript `npm run typecheck` passes with zero errors
  - [ ] All component props typed interface, not `any`
  - [ ] Enum/union types used over bare strings where appropriate

- [ ] **API Contracts**
  - [ ] Every API call maps to existing backend endpoint in apps/api/
  - [ ] No invented endpoints — every route has server counterpart
  - [ ] ApiError class used for all error handling
  - [ ] Error codes mirror backend (API_ERROR_CODES in src/api/errors.ts)
  - [ ] 401 from session-owned client → clear token + notify auth
  - [ ] 401 from non-owning client → throw regular error only

- [ ] **Database Compatibility**
  - [ ] Profile aggregate (GET /profile) returns all sections in one round-trip
  - [ ] Profile completeness from GET /profile/completeness only — never client-computed
  - [ ] Section CRUD (skills/education/experience/projects/certifications/achievements) all CRUD operations mapped to server endpoints
  - [ ] No save that writes nowhere — every writable endpoint returns server-confirmed state

- [ ] **State Management (TanStack React Query)**
  - [ ] Query keys declared in @/api/queryKeys (no inline arrays at call sites)
  - [ ] No deterministic retry of 4xx (except 408/429: max 2 retries)
  - [ ] Mutations never auto-retried (retry: 0)
  - [ ] Stale time: 30s default; gcTime: 5min default
  - [ ] Refetch on window focus: off (per config)
  - [ ] Query invalidation is targeted, not blanket (queryBridge applies narrow invalidations)

- [ ] **Performance & Maintainability**
  - [ ] No console.log statements in production code paths
  - [ ] Memoization (useMemo/useCallback) applied where computation-heavy
  - [ ] Components pure where possible (no external mutable state in render)
  - [ ] Large lists virtualized or capped (React Native ScrollView performance)
  - [ ] Media preloading / cached avatar sources
  - [ ] Configurable timeouts (15s default AbortController timeout)

### Engineering Review Pass/Fail
- **Pass**: All checklist items addressed, typecheck passes, no new defects hidden
- **Fail**: Any uncovered defect, typecheck errors, broken invariants, or `any` used to suppress errors