# MAHAJOB — Master Development Roadmap

## Phase 0: Foundation (Current)

### Completed
- React Native + Expo project setup (SDK 57)
- Authentication system (login/signup/logout with session management)
- Profile CRUD (all sections: skills, education, experience, projects, certifications, achievements)
- Profile completeness percentage (server-derived)
- Privacy controls (visibility, discoverability, message/email/phone)
- Navigation role trees (candidate/employer/college with navConfig.ts)
- Home feed with stories and community feed
- Story creation and viewing (POST /stories, GET /stories)
- Connections (send/accept/decline/cancel/remove)
- Messaging (conversations, messages, read receipts, edit/delete)
- Notifications (unread count, inbox, accept/reject actions)
- Media upload (profile photo, documents with progress)
- Authenticated media reads (images via expo-image headers, video download)
- Design tokens and theming (colors, typography, spacing, radius, elevation)

## Phase 1: Fix Critical Type Errors & Complete Pending Features

### Critical
1. Fix `usePostComments.ts` type errors — 39 TS errors at line 46 preventing typecheck
   - Review CommentForm interface syntax
   - Fix property declarations and type expressions

2. Complete Jobs tab (/jobs)
   - Backend routes exist; implement mobile API module

## Phase 2: Recommendations & Personalization

### Features
1. Intelligent career recommendations — "Recommended for you" on Home feed
   - Backend scoring algorithm
   - Frontend recommendation cards with match rationale
   - Thumbs up/down feedback loop

2. Skill-gap analysis — On job detail screens

## Phase 3: Advanced Features & Pollish

### Features
1. Mentor matching — Find and connect with mentors
   - Filter by industry, skills, location
   - Request mentorship flow
   - Messaging once connected

2. Enhanced college communities — Community feed, program discussions, college jobs

## Phase 4: Scaling & Enterprise

### Features
1. Recruiter dashboards — Advanced hiring analytics
2. Bulk applicant management
3. Enterprise SSO (OAuth2/SAML)
4. API public platform for third-party integrations
5. Advanced analytics (conversion funnels, cohort analysis)
6. White-labeling for enterprise customers

## Phase Gating & Checkpoints

Each phase must pass three independent quality reviews:

### CHECK 1: Engineering Review
- Architecture, types, imports, API contracts, database compatibility
- State management, performance, maintainability
- No any types hiding defects; no ts-ignore disabled checks

### CHECK 2: Functional & Security Review
- Every interaction, validation, data flow, permissions, authentication
- Ownership, persistence, error state, edge cases
- Input validation on both frontend and backend
- Permission enforcement on backend

### CHECK 3: Design & Experience Review
- Design consistency (token-driven colors/typography/spacing)
- Responsiveness (mobile-first, all screen sizes)
- Accessibility (touch targets ≥48px, ARIA labels, screen reader support)
- Keyboard handling, empty states, loading states, error states
- Navigation consistency, overflow handling

### Phase Gate
- All three checks must pass before advancing
- Automated tests (npm test) must pass
- No new StageScreen notices for core features
- Design system compliance verified

---

## Dependencies Between Phases

```
Phase 0 → Phase 1 (critical: type errors + core features)
  │
  ├──→ Phase 2 (recommendations/personalization) — requires Phase 1 stable
  │
  └──→ Phase 3 (advanced networking) — requires Phase 2 stable
      |
      └──→ Phase 4 (enterprise) — requires Phase 3 stable
```

### Phase 1 → Phase 2 Dependencies
- Profile skills data must be stable
- Job detail screen must exist (Phase 1 deliverable)
- Query keys and API modules must be stable

### Phase 2 → Phase 3 Dependencies
- Recommendation engine must be in production
- User interaction data must be available
- Profile completeness must be calculated server-side

### Phase 3 → Phase 4 Dependencies
- All candidate/employer core features stable
- No critical bugs in networking or communities
- Sufficient user data for ML models (Phase 3)

---

## Testing Strategy

### Unit Tests (npm test / node ./scripts/run-vitest.mts)
- All 78 test files, 1223+ tests
- Must pass before any phase advance
- Integration tests skipped until backend running

### Typecheck (npm run typecheck)
- tsc --noEmit must pass with zero errors
- No any types introduced to hide defects
- No ts-ignore or disabled checks that bypass real issues

### ESLint (npm run lint)
- expo lint src must pass
- No new lint violations

### End-to-End
- Backend must be running for integration tests (/api/v1 endpoints)
- Manual flow testing for critical user journeys
- StageScreen audit: every route must be real or honest notice

### Success Criteria
- Recruiter features beyond basic dashboard
- SSO integration tested
- API platform documented and tested

### Dependencies
- All previous phases complete
- Enterprise customer requirements
- Scalability infrastructure
   - College-specific feed
   - Program discussion threads
   - College job postings

3. Alumni networking — Find graduates from same institution
   - Alumni search and filtering
   - Reconnection requests

4. Smart opportunity matching — ML-enhanced matching
   - Match scores on opportunity cards
   - "Surprise me" for reach opportunities
   - Career path projection

5. Post editing/deletion improvements
   - Better optimistic update handling
   - Comment tree structure (if needed)

### Deliverables
- Mentor matching UI and backend
- Enhanced college community tabs
- Alumni networking feature
- Smart matching with match scores

### Success Criteria
- Mentor search and requests functional
- College community tabs enhanced (at least 2 new features)
- Alumni search functional
- Match scores displayed on opportunity cards

### Dependencies
- Phase 2 completion
- Backend ML infrastructure (or third-party integration)
- Sufficient user data for ML models
   - Target vs. current skill comparison
   - Links to skill catalog for level-up

3. Personalized learning paths — In Learning Hub
   - Course sequences based on enrolled programs
   - Progress tracking within paths

4. Verified academic achievements — Verification badges
   - Internal certificate tracking
   - Verification badge on profiles

### Deliverables
- Recommendation engine (Phase 2.1)
- Skill-gap comparison component
- Learning path component with progress
- Certificate verification badges

### Success Criteria
- Recommendations appear on Home feed for authenticated candidates
- Skill-gap analysis renders on job detail screens
- Learning paths available in Learning Hub
- Verification badges visible on profiles

### Dependencies
- Phase 1 completion (core features stable)
- Backend scoring algorithm (or mock for V2)
- Learning catalog expansion
   - Job listing with filters
   - Job detail screen (/jobs/[id])
   - Apply for job flow

3. Complete Employer routes
   - POST /employer/jobs/new — post a job
   - GET /employer/jobs/[id] — manage job
   - GET /employer/applicants/[id] — applicant details
   - GET /employer/messages — messages inbox
   - GET /employer/notifications — notifications

4. Complete Messaging in college tree
   - No mobile caller yet for message section

5. Innovation Lab (/innovation-lab)
   - Backend route exists; implement mobile caller

### Medium Priority
6. Applications tracking (/applications)
   - Detail screen for application status tracking
   - Status visualization using ApplicationStatus enum

7. College detail routes beyond /settings
   - Only /college/settings is implemented: true
   - Implement remaining college detail routes

8. Skill-gap analysis (recommendation engine lite)
   - Basic skill comparison on job detail screens

### Low Priority
9. Learning path enhancements
   - Personalized course recommendations

10. Verification badges for certificates
    - Internal certificate tracking

### Deliverables
- Fixed typecheck (npm run typecheck passes)
- All StageScreen notices resolved or justified
- Jobs tab functional
- Employer dashboard functional (5 of 5 tabs + settings)
- Innovation Lab accessible
- Applications detail screen

### Success Criteria
- npx tsc --noEmit — zero errors
- npx vitest run — all 1223+ tests pass
- No StageScreen for core features (jobs, employer, applications)
- UI component library (Avatar, AppText, AppIcon)
- Real-time WebSocket bridge with REST source of truth
- 1223 unit tests passing
- TypeScript type checks (with some pre-existing errors)
- Environment-aware API base URL resolution
- Push notification setup
- StageScreen honest notices for pending backends

### Known Gaps (Phase 0)
- usePostComments.ts type errors (39 TS errors at line 46)
- Employer many routes implemented: false (StageScreen)
- Jobs tab implemented: false (StageScreen)
- Innovation Lab implemented: false
- Some detail routes implemented: false