# MAHAJOB — Phase 35: Complete Jobs & Opportunities System Report

## 1. Investigated Architecture

### Frontend Architecture
- **Framework**: React Native with Expo SDK 57, React 19
- **Navigation**: Expo Router with role-based route trees (`(candidate)`, `(employer)`, `(college)`)
- **State Management**: TanStack React Query v5 with hierarchical query keys
- **HTTP Client**: Single centralized `apiClient` — no second fetch wrappers
- **API Layer**: All API calls go through `@/api/` modules, never direct `fetch`
- **UI Components**: Custom design system in `src/components/ui/` with semantic tokens from `src/theme/tokens.ts`
- **Component Primitives**: `AppText`, `Avatar`, `Badge`, `Button`, `Card`, `Screen`, `StatusBanner`

### Backend Architecture
- **Framework**: FastAPI
- **API Version**: v1 at `apps/api/app/api/v1/endpoints/`
- **Database**: PostgreSQL with SQLAlchemy ORM
- **API Base**: `GET /api/v1/`

### Authentication & Authorization
- Token-based auth via `expo-secure-store`
- Session validated on mount via `GET /auth/me`
- Role-based access: candidate, employer, college
- All `/opportunities` endpoints gated by `CurrentUser` (any authenticated user)
- `/saved` endpoints gated by `CurrentUser`

## 2. Existing Functionality

### Backend Endpoints (Existing)

| Endpoint | Method | Purpose | Status |
|----------|--------|---------|--------|
| `/opportunities` | GET | Filtered, paged opportunity feed with `type`, `work_mode`, `q`, `page`, `page_size` | ✅ Implemented |
| `/opportunities/{id}` | GET | Single opportunity detail with `requirements[]` and `company` snapshot | ✅ Implemented |
| `/saved` | GET | List candidate's saved items | ✅ Implemented |
| `/saved` | POST | Save a course or lecture (`resource_type: 'course' \| 'lecture'`) | ✅ Implemented |
| `/saved/{id}` | DELETE | Unsave an item | ✅ Implemented |

### Backend Endpoints (Missing — Not Invented)

| Endpoint | Method | Purpose | Status |
|----------|--------|---------|--------|
| `/opportunities/{id}/apply` | POST | Apply for a job | ❌ Not implemented |
| `/applications` | GET | List candidate's applications | ❌ Not implemented |
| `/applications` | POST | Submit a job application | ❌ Not implemented |
| `/saved` | POST (with `resource_type: 'opportunity'`) | Save an opportunity | ❌ Not implemented (supports course/lecture only) |

### Frontend (Pre-Existing)
- `/jobs` tab — previously a `StageScreen` honest notice
- `/jobs/[id]` detail — previously a `StageScreen` honest notice
- Route declared in `src/config/navConfig.ts` as `implemented: true`