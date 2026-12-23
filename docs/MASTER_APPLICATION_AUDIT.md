# MAHAJOB — Complete Application Audit














## 15. Android & Expo Configuration

### 15.1 Native Generation
- `ios/` and `android/` generated via Continuous Native Generation
- Configured in `app.json` and config plugins
- Never create/edit native directories by hand

### 15.2 Development Builds
- Required after adding native modules: `npx expo run:ios|android`
- Or `eas build --profile development` for cloud builds

### 15.3 EAS Commands
- `eas build` — build and sign in cloud
- `eas update` — OTA updates
- `eas prebuild` — generate native code

### 15.4 API Base URL Resolution
- Platform-aware resolution in `src/lib/env.ts`
- Physical device gets LAN address automatically
- Emulator uses `10.0.2.2`
- Web uses `localhost`
- `needsDeviceConfiguration` flag when physical device uses non-routable address

---
*End of Audit Sections 1-15*
## 14. Dependencies & Configuration

### 14.1 Key Dependencies
| Category | Packages |
|---|---|
| Expo | `expo ~57.0.25`, `expo-router ~57.0.23` |
| State | `@tanstack/react-query ^5.104.0` |
| UI | `react-native-gesture-handler`, `react-native-reanimated 4.5.1`, `react-native-safe-area-context` |
| Media | `expo-image-picker`, `expo-file-system`, `expo-clipboard` |
| Notifications | `expo-notifications` |
| Navigation | `expo-linking`, `expo-web-browser` |

### 14.2 Dev Dependencies
- `typescript 5.9.3`, `vitest ^5.0.2`, `playwright ^1.64.1`
- `eslint ^9.0.0`, `eslint-config-expo`

### 14.3 Configuration Files
- `package.json` — scripts and dependencies
- `app.json` — Expo configuration
- `tsconfig.json` — TypeScript config
- `vitest.config.mts` — Vitest config
- `eslint.config.mjs` — ESLint config
- `.env.example` — Environment variables

### 14.4 Environment Configuration
- Platform-aware API base URL resolution in `src/lib/env.ts`
- Physical device gets LAN address automatically
- Emulator uses `10.0.2.2`
- Web uses `localhost`
- `needsDeviceConfiguration` flag when URL cannot exist on hardware
## 13. Existing Tests

### 13.1 Test Suite
- **78 test files**, **1223 tests passed**, **59 skipped** (integration needs backend)
- All unit tests pass without backend
- Integration tests skipped until backend is running

### 13.2 Test Coverage Areas
- API error handling and codes
- Query key invalidation
- Real-time event bridging
- Authentication session flow
- Profile section CRUD
- Skill catalog search
- Notification accept/reject
- Connection management
- Story creation and viewing
- Media upload (model tests)
- Password rules validation
- Role guard logic

### 13.3 Test Gaps
- End-to-end flows require running backend
- Employer route implementations
- College detail routes beyond settings
- Job listing and application flows
- Messaging conversation screens
## 12. Security & Privacy

### 12.1 Authentication Security
- Token stored in expo-secure-store (async)
- Session validated on mount via `GET /auth/me`
- 401 on session invalidates token immediately
- Realtime socket uses stored token at connect time (not held persistently)

### 12.2 Privacy Controls
- Profile visibility (`profile_visibility`: public | private | connections_only)
- Discoverable (`discoverable`: true | false)
- Allow messages (`allow_messages`: true | false)
- Show email/phone (`show_email`, `show_phone`: true | false)

### 12.3 Device Configuration
- `needsDeviceConfiguration` flag when API base URL cannot exist on hardware
- Emulator: `10.0.2.2`, Physical device: LAN address, Web: `localhost`
- LAN override (`EXPO_PUBLIC_API_BASE_URL_LAN`) for physical Android devices

### 12.4 Data Privacy
- No mock data in production functionality
- Server-derived completeness percentage only
- Unread notification count from server only (client never tallies)
## 11. Error Handling

### 11.1 Error Classes
- `ApiError` with `status`, `code`, `message`, `details`, `requestId`
- Predicates: `isUnauthenticated` (401), `isForbidden` (403), `isValidation` (422), `isConflict` (409)

### 11.2 Error Flow
1. API client catches network errors, timeouts, aborts
2. Server errors parsed into `ApiError` from envelope or fallback
3. 401 from session-owned client → clear token + notify auth provider
4. 401 from non-owning client → throw as regular error (no session impact)
5. Validation errors (422) → field errors stripped of `body.` prefix

### 11.3 Error States in UI
- Persistent banners/inline messages (not toasts for critical errors)
- Empty states with retry action
- Loading skeletons during data fetch
## 10. File & Image Uploads

### 10.1 Upload Contract
- **Raw request body** (not JSON, not multipart) — enables real progress via `expo-file-system`
- **Two transports**: native (`File.createUploadTask`) on device, XHR on web
- **Content-Type**: File's `mimeType` from picker
- **Authorization**: Bearer token attached

### 10.2 Media Kinds
- `image`, `video`, `document`
- Video capped at 10MB (`max_bytes`)

### 10.3 Uploadable Types
- Profile photo (`PUT /users/me/photo?kind=image`)
- Documents (`POST /media` for resumes/certificates)
- Post media (images/videos in composer)

### 10.4 Authenticated Media Reads
- `GET /media/{id}` — bytes only to authenticated caller
- `authenticatedImageSource()` attaches bearer token via `expo-image` headers
- `loadPlayableVideoUri()` downloads video to cache then hands to player
## 9. Notifications

### 9.1 Push Notification Setup
- `PushBootstrap` in root layout authenticates Expo push notifications
- Device token stored in `pushDeviceStore`
- On logout: unregister with 2s timeout, then clear

### 9.2 Notification Inbox
- **List**: `GET /notifications` (keyset pagination, 30 per page)
- **Unread count**: `GET /notifications/unread-count` (server-derived, capped at 9+)
- **Actions**: Accept/reject connection requests
- **Mark read**: Individual or all

### 9.3 Badge Logic
- Server's unread count only
- Zero and "unknown" both render no badge
- `9+` above nine, not growing numbers that cause reflow
- Accessible label in words, not just badge

### 9.4 Real-time Integration
- `notification.created` event invalidates both the inbox list query key and the unread count key
- No polling — count corrected on app focus via React Query focus refetch
- Three moments count can change: event arrives, connection actions resolve, focus refetch
## 8. UI Component Library

### 8.1 Core Components (`src/components/ui/`)
- **Avatar** — with initials fallback, deterministic tint, authenticated image source
- **AppText** — typography primitive, uses semantic tokens never raw values
- **AppIcon** — platform-adaptive icons

### 8.2 Design System Compliance
- **Color**: Semantic names only (`colors.colorPrimary`, never raw hex)
- **Spacing**: 4pt scale (`spacing.xs` through `spacing.xxxl`)
- **Radius**: None, sm, control, card, dialog, sheet, full
- **Elevation**: None, sm, md, lg (shadow objects, not CSS)
- **Touch targets**: ≥48px primary, ≥44px inline secondary
- **Input height**: 48px
- **Breakpoints**: 360 / 390 / 431 / 768 / 1024 (min-width)

### 8.3 Styling Pattern
- All colors from `src/theme/tokens.ts`
- No raw hex values in component code
- Components read semantic names (`colors.colorPrimary`)
## 7. API Integration

### 7.1 Central API Client
- **One HTTP client** only (no second fetch wrappers)
- `apiClient` owns the session — 401 clears token + notifies auth provider
- `createApiClient()` for secondary services (message service) — does NOT own session
- Features call `apiClient` directly — no inline `fetch`

### 7.2 API Modules
| Module | Endpoints |
|---|---|
| `auth.ts` | `/auth/signup`, `/auth/login`, `/auth/me` |
| `profile.ts` | `/profile`, `/profile/completeness`, `/profile/skills`, `/profile/education`, `/profile/experience`, `/profile/projects`, `/profile/certifications`, `/profile/achievements`, `/profile/privacy`, `/profile/preferences` |
| `stories.ts` | `/stories`, `/stories/{id}`, `/stories/{id}/view`, `/stories` (create) |
| `connections.ts` | `/connections`, `/connections/{id}/accept`, `/connections/{id}/decline`, `/connections/{id}/cancel`, `/connections/{id}` |
| `messages.ts` | `/conversations`, `/conversations/{id}`, `/conversations/{id}/messages`, `/messages/{id}`, `/messages/{id}` |
| `notifications.ts` | `/notifications`, `/notifications/unread-count` |
| `media.ts` | Upload/profile photo, document upload, media reads |
| `jobs.ts` | (not yet implemented in mobile API module — route exists on backend) |

### 7.3 API Error Handling
- All errors go through `ApiError` class
- Error codes mirror backend (`API_ERROR_CODES` in `src/api/errors.ts`)
- Features map these predictably — never parse raw responses

### 7.4 Error Flow
1. API client catches network errors, timeouts, aborts
2. Server errors parsed into `ApiError` from envelope or fallback
3. 401 from session-owned client → clear token + notify auth provider
4. 401 from non-owning client → throw as regular error (no session impact)
5. Validation errors (422) → field errors stripped of `body.` prefix
## 6. State Management (TanStack React Query)

### 6.1 Query Configuration
- **Default staleTime**: 30 seconds
- **Default gcTime**: 5 minutes
- **Refetch on window focus**: Off
- **Query retry**: Never retry 4xx (except 408/429); retry 2x for 408/429

### 6.2 Mutation Configuration
- **Never auto-retried**: Callers decide
- **Retry count**: 0

### 6.3 Query Keys (hierarchical, domain-prefixed)
- `['auth', 'me']` — principal
- `['profile']` — profile aggregate
- `['profile', 'completeness']` — completeness percentage
- `['skills', 'catalog', query]` — skill search
- `['posts']` — community feed
- `['posts', 'mine']` — user's own posts
- `['notifications']` — inbox list
- `['notifications', 'unread-count']` — badge number
- `['connections']` — relationship requests
- `['stories']` — opportunity stories
- `['courses']` — learning catalogue

### 6.4 Key Features
- Query keys are hierarchical and domain-prefixed, so invalidation can target a whole branch
- No inline strings at call sites — keys declared in `@/api/queryKeys`
- Mutation keys not auto-retried
- Focus refetching when user returns to app (no polling)
## 5. Navigation & Routing

### 5.1 Route Inventory
Declared in `src/config/navConfig.ts` with three role trees:

**Candidate Tabs** (5):
- Home (`/home`) — implemented
- Jobs (`/jobs`) — **NOT implemented** (StageScreen)
- Messages (`/messages`) — implemented
- Learn (`/learn`) — implemented
- Profile (`/profile`) — implemented

**Employer Tabs** (5):
- Dashboard (`/employer/home`) — implemented
- Company (`/employer/company`) — implemented
- Jobs (`/employer/jobs`) — **NOT implemented**
- Applicants (`/employer/applicants`) — **NOT implemented**
- More (`/employer/more`) — implemented

**College Tabs** (4):
- Dashboard (`/college/home`) — implemented
- Institution (`/college/institution`) — implemented
- Programs (`/college/programs`) — implemented
- More (`/college/more`) — implemented

### 5.2 Detail Routes (per role)
Candidate detail routes (18 routes):
- Job details, Story, Course, Lecture, Demo lesson, My Learning, Public profile, Conversation, Call, Applications, Community, Saved, Connections, Companies, Add post, Innovation Lab, Profile edit, Profile skills, Education, Experience, Projects, Certificates, Achievements, Preferences, Edit profile, Notifications, Settings

Employer detail routes (7 routes): New job, Manage job, Applicant details, Messages, Notifications, Settings

### 5.3 Public Routes
`/`, `/login`, `/signup`, `/reset-password`, `/boot`, `/onboarding`, `/onboarding-complete`

### 5.4 Navigation Rules
- Candidate and employer trees are **disjoint** — cross-role deep links are bounced by `RoleGuard.tsx`
- Screens are either real or honest `StageScreen` notices (never mocked)
- Every route must be declared in `navConfig.ts`; `routeTree.test.ts` asserts inventory consistency
## 4. User Profiles

### 4.1 Profile Aggregate
Single round-trip `GET /profile` returns:
- `identity` — name, avatar_url, public_id, username, handle
- `skills` — candidate skills with levels and years
- `education` — education entries
- `experience` — work experience entries
- `projects` — project entries
- `certifications` — certification entries
- `achievements` — achievement entries
- `preferences` — work modes, employment types, locations
- `privacy` — visibility and discoverability settings
- `completeness` — server-derived percentage (`GET /profile/completeness`)

### 4.2 Profile Sections (CRUD per section)
- **Skills**: `fetchMySkills`, `addSkill`, `updateSkill`, `removeSkill`
- **Education/Experience/Projects**: Shared section API (`sectionApi`) with list/create/patch/remove
- **Certifications/Achievements**: Same section descriptor as education/experience/projects

### 4.3 Profile Completeness
- Server-derived from `GET /profile/completeness`
- Displayed as 8px track with filled progress bar (not a circular ring)
- Never computed on client

### 4.4 Public Profiles
- Lookup via `GET /users/lookup?query=`
- Public profile screen at `/user/[id]`
- No edit controls on public profiles
## 3. Authentication & Authorization

### 3.1 Session Resolution
- **On mount**: With stored token, resolves via `GET /auth/me`; app stays in `loading` until server responds
- **Without token**: Immediately settles as `unauthenticated`
- **Auth failure**: Genuine 401/403 from `/auth/me` clears token and demotes session; transient failures (network, timeout, 5xx) preserve token and expose retry

### 3.2 Login Flow
1. POST `/auth/login` with `{email, password}`
2. Store `access_token` in secure store
3. Fetch principal via `GET /auth/me`
4. Transition to `authenticated` status, open realtime socket

### 3.3 Logout Flow
1. Unregister push device (best-effort, 2s timeout)
2. Clear token from secure store
3. Clear media auth cache
4. Reset playback state
5. Stop realtime socket
6. Clear query cache
7. Demote session to `unauthenticated`

### 3.4 Roles
- `candidate` — students/job seekers (primary user type)
- `employer` — recruiters (separate authenticated tree)
- `college` — institution representatives (separate tree)

### 3.5 Session State Machine
```
loading -> authenticated | unauthenticated -> forbidden
```
## 2. Architecture Overview

### 2.1 Frontend Stack
- **Framework**: React Native with Expo (SDK 57)
- **Navigation**: Expo Router (file-based routing in `src/app/`)
- **State Management**: TanStack React Query v5
- **HTTP Client**: Single centralized `apiClient` in `src/api/client.ts`
- **Realtime**: Custom WebSocket client in `src/realtime/client.ts` with event bridge to Query Cache
- **Navigation**: Expo Router with role-based trees (`(candidate)`, `(employer)`, `(college)`)
- **UI Component Library**: Custom components in `src/components/ui/`
- **Design System**: Semantic tokens in `src/theme/tokens.ts`

### 2.2 Backend Stack
- **Framework**: FastAPI
- **API Version**: v1 at `apps/api/app/api/v1/endpoints/`
- **Database**: PostgreSQL (implied by FastAPI + SQLModel patterns)

### 2.3 Key Directories
| Directory | Purpose |
|---|---|
| `src/app/` | Expo Router screens and navigators |
| `src/api/` | API client and module endpoints |
| `src/features/` | Feature-specific business logic |
| `src/theme/tokens.ts` | Design tokens (colors, typography, spacing, etc.) |
| `src/config/navConfig.ts` | Route inventory — single source of truth |
| `src/auth/` | Authentication provider and session management |
| `src/realtime/` | WebSocket client + query bridge |
| `src/lib/` | Utility functions (env, apiBaseUrl, mediaUrls) |

## 1. Project Overview

**MAHAJOB** is an academic, professional networking, learning and career development platform built with React Native (Expo) and a FastAPI backend. The mobile app is `@mahajob/mobile` (SDK ~57.0.25, React 19, React Native 0.86.3).

**Codebase location**: `c:\mahaa`

**Roles supported**:
- `candidate` — students and job seekers
- `employer` — recruiters and companies
- `college` — institution representatives