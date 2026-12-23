# MAHAJOB — Product Feature Recommendations

## 1. Intelligent Career Recommendations

### User Problem
Users struggle to discover relevant opportunities (jobs, internships, courses) that match their skills, experience, and career goals. The current feed is chronological and not personalized.

### Proposed Solution
Implement a recommendation engine that scores opportunities based on:
- User's skill levels and years of experience
- Completed education and certifications
- Profile completeness
- Previously expressed interests (saved posts, selected career preferences)
- Alumni network data (if available)

### User Experience
- "Recommended for you" section on Home feed
- Opportunity cards with match percentage rationale
- "Why this matches your profile" tooltip

## 2. Skill-Gap Analysis

### User Problem
Users don't know which skills they need to develop to reach their career goals. They compare their current skill set against target roles or desired career paths.

### Proposed Solution
After a user views a job detail or selects a career preference, show a skill-gap analysis:
- Target skill requirements from the job/role
- User's current skill levels

## 3. Personalized Learning Paths

### User Problem
Users want to know what to learn next to advance their careers, but the learning catalog (courses) is not personalized to their current level or goals.

### Proposed Solution
Build personalized learning paths that:
- Start from user's current enrolled courses
- Factor in completed certifications and achievements

## 4. Verified Academic Achievements

### User Problem
Users have academic credentials (degrees, diplomas, certificates) that could be verified and displayed more prominently. Currently, certifications are stored but not verified or shown with verification status.

### Proposed Solution
Implement verified academic achievements:
- Server-verified certificate records with issue date and granting institution
- Verification badge display on public profiles

## 5. Mentor Matching

### User Problem
Students and early-career professionals want guidance from experienced practitioners but have no structured way to find and connect with mentors.

### Proposed Solution
Implement mentor matching based on:
- Career path alignment
- Shared skills or industry

## 6. College Communities (Enhanced)

### User Problem
College workspace exists but is limited to 4 basic tabs (home, institution, programs, more). There's no community feed, job posting, or program-specific networking.

### Proposed Solution
Enhance college communities with:
- College-specific feed (events, announcements, opportunities)
- Job/internship posting by colleges

## 7. Alumni Networking

### User Problem
Graduates lose connection with their university peers and have no way to reconnect for networking, mentoring, or opportunity sharing.

### Proposed Solution
Alumni networking feature that:
- Tracks graduation year and degree
- Finds alumni from same institution and graduation year

## 8. Smart Opportunity Matching (Advanced)

### User Problem
Even with recommendations, users miss opportunities that are a strong match but don't exactly match their current profile keywords.

### Proposed Solution
Machine-learning-enhanced matching that:
- Considers career trajectory, not just current skills
- Factors in openness to new industries/roles
- Learns from user interactions (applications, saves, interviews)
- Surfaces "reach" opportunities (ambitious but attainable)

### User Experience
- Match score on opportunity cards
- "Surprise me" button for reach opportunities
- Career path projection over 12-24 months

### Frontend Requirements
- Match score display on opportunity cards
- "Surprise me" toggle
- Career path visualization

### Backend Requirements
- ML-enhanced scoring model
- Trajectory tracking
- Feedback loop from user interactions

### Dependencies
- Recommendation engine (see above)
- User interaction tracking
- ML infrastructure

### Testing Requirements
- A/B test match score correlation
- Diversity of recommendations
- User satisfaction surveys

### Development Priority
Low — Advanced feature; requires ML infrastructure and significant data
- Filters by industry, company, location
- Allows reconnection requests (similar to connection requests)
- Alumni spotlight/feature stories

### User Experience
- Alumni tab in profile or college workspace
- Search and filter by graduation year, industry, company
- "Connect with alumni" button
- Alumni activity feed

### Frontend Requirements
- Alumni listing component
- Filter UI (graduation year, industry, company, location)
- "Connect with alumni" button (familiar connection request pattern)

### Backend Requirements
- Alumni profile data (graduation year, degree, institution)
- Alumni matching algorithm
- Reconnection request API (similar to `POST /connections`)

### Database Requirements
- Graduation year and degree tracking
- Alumni connection requests
- Institution-degree mapping

### API Requirements
- `GET /alumni?institution=&graduationYear=&industry=&location=`
- `POST /alumni/requests` (reconnection)
- Similar to existing connection API

### Dependencies
- Institution tracking in user profiles
- Existing connection infrastructure
- User role as candidate (alumni are former students)

### Testing Requirements
- Matching algorithm correctness
- Request flow tests
- Privacy controls (opt-out from alumni search)

### Development Priority
Low — Nice-to-have for V2; depends on institution tracking data
- Program-specific discussions
- Alumni network browsing
- College events and workshops listing

### User Experience
- College dashboard with additional community tab
- Feed of college-relevant opportunities
- Program-specific pages with discussion threads
- Alumni directory with filters

### Frontend Requirements
- Community tab in college workspace
- Feed component adapted for college context
- Program detail screen with discussion threads
- Alumni directory component

### Backend Requirements
- College feed endpoint: `GET /college/feed?institutionId=&limit=`
- Job posting by colleges: `POST /college/jobs`
- Program discussions: `GET/POST /programs/{id}/discussions`
- Alumni data API

### Dependencies
- Existing college tree structure
- Existing feed/post infrastructure (adapted for college)
- User institution association data

### Testing Requirements
- College feed correctness
- Community tab navigation
- Discussion thread flow

### Development Priority
Medium — Enhances existing college workspace; leverages existing feed infrastructure
- Geographic proximity (optional)
- Availability willingness
- Mentorship goals (skill development, career guidance, networking)

### User Experience
- "Find mentors" section in profile or learning hub
- Filter by industry, skills, location
- View mentor profiles with bio and expertise
- Request mentorship (subject to acceptance flow)
- Messaging once connected

### Frontend Requirements
- Mentor search and listing component
- Mentor profile card
- Mentorship request flow
- Messaging once connected

### Backend Requirements
- Mentor profile model (user ID, industry, skills, availability, goals)
- Matching algorithm
- Mentorship request API: `POST /mentorship/requests`
- Accept/reject flow: `PATCH /mentorship/requests/{id}`

### Database Requirements
- Mentor profiles (extended user records or separate model)
- Mentorship request tracking
- Acceptance/rejection state

### API Requirements
- `GET /mentorship/search?filters=`
- `POST /mentorship/requests`
- `PATCH /mentorship/requests/{id}` (accept/reject)
- `GET /mentorship/requests` (view requests)

### Dependencies
- User role identification (candidate vs employer)
- Existing connection/conversation infrastructure
- Profile data for matching criteria

### Testing Requirements
- Matching algorithm correctness
- Request flow tests
- Accept/reject flow tests

### Development Priority
Medium — Valuable career development feature; leverages existing social infrastructure
- Link to verification service (e.g., blockchain-based credentials, institutional API)
- Employer-facing verification tool

### User Experience
- Verified badge next to certificate name on profile
- "Verified by [institution]" tooltip
- Employer can click to verify authenticity
- Option to import credentials from connected academic institutions

### Frontend Requirements
- Verification status component
- Badge rendering on profile and public profiles
- Employer verification modal

### Backend Requirements
- Certificate verification service or institutional API integration
- Verified certificate read model with `verified_at`, `institution`, `issue_date`
- Employer-facing verification endpoint: `GET /certificates/{id}/verify`

### Database Requirements
- Certificate model extension: `verified`, `institution`, `issue_date`, `verification_code`
- Audit trail for verification events

### API Requirements
- `GET /profile/certifications` already returns certification data
- New: `GET /certificates/{id}/verify` for employer-facing verification
- Potentially: institutional import APIs

### Dependencies
- Existing certification CRUD (`profile/certifications`)
- Institutional partnership APIs (external)
- Verification service infrastructure

### Testing Requirements
- Verification flow tests
- Badge rendering correctness
- Institution API integration tests

### Development Priority
Low — Depends on external institutional partnerships; can start with internal certificate tracking
- Recommend next courses based on career preferences
- Sequence courses for logical skill progression

### User Experience
- "Recommended for you" section in Learning Hub
- Path with estimated time to completion
- Progress tracking within the path
- Option to skip ahead if prerequisites are met

### Frontend Requirements
- Learning path component in Learning Hub
- Progress tracking UI
- Integration with course enrollment system
- "Start path" navigation

### Backend Requirements
- New endpoint: `GET /learning/paths?userId=&preferences=&goals=`
- Path data: ordered course list, prerequisites, estimated durations
- Progress tracking API: `PATCH /courses/{id}/enrollment` or similar

### Database Requirements
- Path definitions with course sequences
- User progress per path
- Prerequisite tracking (completed courses/certifications)

### API Requirements
- `GET /learning/paths` with user context
- `PATCH` progress endpoints

### Dependencies
- Existing course catalog and enrollment system
- User preference data
- Certification/achievement data

### Testing Requirements
- End-to-end path generation tests
- Progress tracking correctness

### Development Priority
Low — Nice-to-have for V2.1; depends on learning catalog expansion
- Missing skills with suggested learning resources
- Priority ranking (critical vs. nice-to-have)

### User Experience
- Sidebar or modal on job detail screen
- "You have 3/5 required skills" progress bar
- Clickable links to skill catalog to level up
- Comparison view: "Your level: Beginner → Target: Intermediate"

### Frontend Requirements
- Component to render skill gap comparison
- Integration with `skillCatalog` API for level-up navigation
- Persistent storage of user's skill levels (already in profile)

### Backend Requirements
- New endpoint or enhanced `GET /skills/catalog` with target role filtering
- Role-to-skills mapping data
- Priority scoring for missing skills

### Database Requirements
- Store target role skill requirements
- User-skill mapping already exists in profile `skills` section

### API Requirements
- Enhance existing skill catalog or new endpoint: `GET /skills/analyze?targetRole=&userId=`
- Response: `{ has: [...], missing: [...], priority: [...] }`

### Dependencies
- Existing skill catalog API (`GET /skills/catalog`)
- Profile skills data
- Role-skills mapping dataset

### Testing Requirements
- Unit tests for gap detection logic
- Edge cases: user has all skills, user has no overlapping skills

### Development Priority
Medium — Valuable career development feature; leverages existing skill infrastructure
- Refine feedback (thumbs up/down) to improve future recommendations

### Frontend Requirements
- New query key: `recommendations` or `opportunities/recommended`
- Component to render recommendation cards with match rationale
- Feedback mechanism (thumbs up/down) to mutate preference state
- Navigation from recommendation to opportunity detail

### Backend Requirements
- New endpoint: `GET /recommendations/opportunities` or similar
- Scoring algorithm considering user profile, skills, preferences
- Pagination or limit parameter
- Response includes match rationale data

### Database Requirements
- Store user preference signals (thumbs up/down on recommendations)
- Possibly expand profile aggregate with `careerPreferences` extension
- Index for recommendation scoring

### API Requirements
- `GET /recommendations/opportunities?limit=10&cursor=?`
- Response: `{ items: [...], has_more: boolean, cursor: string }`

### Security Requirements
- Only authenticated candidates see recommendations
- No exposure of other users' data through recommendation scores
- Rate limiting on recommendation requests

### Dependencies
- Skill-gap analysis (see below)
- Profile completeness data
- Opportunity catalog indexing

### Testing Requirements
- Unit tests for recommendation scoring algorithm
- A/B test feedback loop (thumbs up/down correlation with application rates)
- Load testing for recommendation endpoint

### Development Priority
Medium — Nice-to-have for V2; requires backend algorithm and data modeling