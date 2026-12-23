# PHASE 32 — PRODUCT IMPROVEMENT ROADMAP

## Overview


### Phase 34 — Home Feed

**Objective:** Improve post creation, feed loading, comments, likes, sharing and navigation.

### Phase 35 — Public Profiles and Networking

**Objective:** Improve public profiles, connections and people discovery.

### Phase 36 — Jobs and Internships

**Objective:** Improve job discovery, applications and tracking.

### Phase 37 — Competitions and Opportunities

**Objective:** Improve hackathons, events and challenge participation.

### Phase 38 — Learning

**Objective:** Improve courses, learning progress and skill development.

### Phase 39 — Messaging and Notifications

**Objective:** Implement or improve professional communication.

### Phase 40 — Career Intelligence

**Objective:** Introduce opportunity matching, career dashboards and skill gap analysis.

**Features:**
- Skill gap analysis against target careers
- Career growth dashboard
- Application tracking dashboard
- Opportunity matching engine

**Bugs addressed:**
- P3: No career intelligence features
- P3: No skill gap analysis
- P3: No application dashboard

**Files likely affected:**
- src/features/career/ - new directory
- src/features/skills/ - expand skill gap analysis
- src/types/ - add career target types

**Backend requirements:**
- Create career matching algorithm
- Add skill gap API
- Add career dashboard data
- Add milestone tracking

**Database changes:**
- Create career_targets table
- Create career_milestones table
- Add skill mapping tables

**Tests required:**
- Skill gap analysis accuracy
- Career dashboard data
- Milestone tracking

**Acceptance criteria:**
- Users can select target careers
- Skill gap analysis shows specific gaps
- Dashboard displays career progress
- Milestones tracked

**Estimated complexity:** 4-6 days

**Features:**
- Add direct messaging between connections
- Improve notification system
- Add read receipts
- Add attachment support

**Bugs addressed:**
- P2: Message service is separate, not integrated
- P3: Limited attachment support
- P3: No read receipts in conversations

**Files likely affected:**
- src/features/messages/ - expand messaging
- src/realtime/queryBridge.ts - add messaging events
- src/api/messages.ts - add send message endpoint

**Backend requirements:**
- Add send message endpoint
- Add message attachments
- Add read receipt tracking
- Real-time message events

**Database changes:**
- Create messages table
- Create message_attachments table
- Add read_receipts table

**Tests required:**
- Message sending and receiving
- Attachment handling
- Read receipt tracking

**Acceptance criteria:**
- Can send messages to connections
- Attachments supported
- Read receipts work
- Real-time updates

**Estimated complexity:** 5-6 days

**Features:**
- Add quiz support for courses
- Add learning progress tracking
- Add certificate generation
- Add skill gap analysis

**Bugs addressed:**
- P2: No quiz endpoints
- P2: No certificate endpoints
- P3: Limited learning progress visibility

**Files likely affected:**
- src/api/courses.ts - add quiz, certificate endpoints
- src/features/learn/ - expand learning hub
- src/features/skills/ - skill gap analysis

**Backend requirements:**
- Add quiz attempts and results
- Add course completion tracking
- Add certificate generation
- Add skill gap analysis API

**Database changes:**
- Create quiz_attempts table
- Create certificates table
- Add progress tracking fields

**Tests required:**
- Quiz taking and scoring
- Certificate generation
- Skill gap analysis

**Acceptance criteria:**
- Quizzes available in courses
- Progress tracked accurately
- Certificates issued on completion
- Skill gap analysis shows gaps

**Estimated complexity:** 4-5 days

**Features:**
- Implement competitions and events listing
- Add registration for opportunities
- Add deadline display
- Add participation tracking and certificates

**Bugs addressed:**
- P1: All competitions StageScreen
- P2: No registration or tracking
- P3: No event listings

**Files likely affected:**
- src/features/opportunities/ - new directory
- src/app/(candidate)/ - add navigation tabs

**Backend requirements:**
- Create competitions/events router
- Add registration endpoint
- Add eligibility checking
- Add certificate generation

**Database changes:**
- Create competitions table
- Create event table
- Create registrations table
- Create certificates table

**Tests required:**
- Competition/event listing
- Registration flow
- Certificate generation

**Acceptance criteria:**
- Hackathons/competitions visible in Learn tab
- Registration works
- Deadlines displayed
- Certificates issued on completion

**Estimated complexity:** 4-5 days

**Features:**
- Implement /opportunities router with job listings
- Add job search with filters
- Add application submission and tracking
- Add saved jobs functionality

**Bugs addressed:**
- P1: Jobs entirely StageScreen (no backend)
- P2: No application tracking
- P3: No saved jobs

**Files likely affected:**
- src/app/(candidate)/jobs.tsx - replace StageScreen
- src/api/opportunities.ts - new file (or extend existing)
- src/features/jobs/ - new feature directory

**Backend requirements:**
- Create opportunities router in FastAPI
- Add job search and filter endpoints
- Add application submission and tracking
- Add saved/jobs endpoint

**Database changes:**
- Create opportunities table
- Create applications table
- Add job-status tracking fields

**Tests required:**
- Job listing and search
- Application submission and tracking
- Save/unsave jobs

**Acceptance criteria:**
- Jobs visible in home tab
- Search and filters work
- Applications can be submitted and tracked
- Jobs can be saved

**Estimated complexity:** 5-7 days

**Features:**
- Implement "People you may know" feature
- Fix public profile privacy filtering
- Add connection suggestion algorithm
- Improve user discovery search

**Bugs addressed:**
- P2: Public profile field filtering edge cases
- P3: No suggested connections
- P3: User discovery could be improved

**Files likely affected:**
- src/features/people/usePeopleSearch.ts
- src/features/people/PeopleSearchResults.tsx
- src/api/users.ts - add discoverability filtering

**Backend requirements:**
- Add discoverability filter to /users/lookup
- Implement "people you may know" algorithm
- Add connection suggestion API

**Database changes:**
- Add indexing on discoverable flag
- Add algorithm data if needed

**Tests required:**
- Public profile privacy tests
- Connection suggestion tests

**Acceptance criteria:**
- Public profiles never expose private data
- "People you may know" shows relevant suggestions
- User discovery respects privacy settings

**Estimated complexity:** 3-4 days

**Features:**
- Implement post sharing functionality
- Fix comment editing and deletion
- Add duplicate post detection
- Improve feed pagination and loading states
- Add post sharing via native sharing API

**Bugs addressed:**
- P2: Comment editing/deletion not functional
- P3: No post sharing
- P3: Duplicate posts not detected

**Files likely affected:**
- src/features/feed/CommentsSheet.tsx - add edit/delete
- src/api/posts.ts - add comment edit/delete
- src/features/feed/CommunityFeed.tsx - add sharing, duplicate detection

**Backend requirements:**
- Implement POST /posts/{id}/comments/{commentId} edit endpoint
- Implement DELETE /posts/{id}/comments/{commentId} with ownership
- Add post sharing / activity tracking

**Database changes:**
- Add comment editing audit trail if required
- Add post share tracking if required

**Tests required:**
- Comment edit/delete with ownership
- Share functionality

**Acceptance criteria:**
- Comments can be edited by author
- Comments can be deleted by author
- Posts can be shared via system share
- No duplicate posts in feed

**Estimated complexity:** 4-5 days
Phased implementation plan based on the complete MAHAJOB application audit.

### Phase 33 — Critical Errors

**Objective:** Fix authentication, crashes, backend connectivity, broken APIs and data integrity.

**Features:**
- Fix password rule parity between client and server schemas
- Implement missing DELETE /posts/{id}/comments/{commentId} endpoint
- Fix comment editing ownership checks
- Resolve API base URL configuration for physical Android devices
- Fix public profile privacy field filtering

**Bugs addressed:**
- P0: Password rule mismatch, data exposure
- P1: Comment deletion, post edit ownership
- P2: Privacy boundary enforcement

**Files likely affected:**
- src/api/posts.ts - add comment deletion
- src/api/profile.ts - verify privacy enforcement
- src/lib/passwordRules.ts - update rules
- .env configuration files

**Backend requirements:**
- Add comment deletion endpoint with ownership check
- Add post edit ownership verification
- Ensure password validation in auth.py matches client

**Database changes:**
- None required if endpoints are purely validation-focused

**Tests required:**
- Unit tests for comment deletion with ownership
- Integration tests for password validation
- API contract tests

**Acceptance criteria:**
- Password rules match server schema (min 8, max 128, ≥1 letter, ≥1 digit)
- Comments can be deleted by author only
- Posts can be edited by author only
- Physical device can connect to backend

**Estimated complexity:** 2-3 days