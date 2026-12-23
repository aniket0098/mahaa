# MAHAJOB — Complete Feature Inventory
## A. Authentication and Account Management



















## T. Administrative Functionality (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Admin/root access | NOT IMPLEMENTED | No admin routes or UI |
| System settings | NOT IMPLEMENTED | No admin panel |
| User management | NOT IMPLEMENTED | No admin tools |
## S. Search and Discovery (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Skill catalog search (in DashboardHeader) | FULLY IMPLEMENTED | `searchSkillCatalog` API + results in header |
| People search by name/@username (in DashboardHeader) | FULLY IMPLEMENTED | `usePeopleSearch` hook + `PeopleSearchResults` |
| Search expands in-place (pill <-> input) | FULLY IMPLEMENTED | DashboardHeader search toggle |
| Search results: people open public profile | FULLY IMPLEMENTED | Each person result opens public profile or offers connection |
| Search results: skills open `/profile/skills` | FULLY IMPLEMENTED | Each skill result navigates to profile section |
| No-search results message | FULLY IMPLEMENTED | Honest "no people/skills match" messaging |
| `/search` route | NOT IMPLEMENTED | No dedicated search route; search lives in header |
## R. Career Recommendations (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Smart opportunity matching | NOT IMPLEMENTED | No recommendation engine UI |
| Skill-gap analysis | NOT IMPLEMENTED | No analysis UI |
| Personalized learning paths | NOT IMPLEMENTED | No path generation |
## Q. Events and Workshops (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Events listing | NOT IMPLEMENTED | No UI or API found |
| Workshop registration | NOT IMPLEMENTED | No flow |
| Event details | NOT IMPLEMENTED | No detail screen |
## P. College Communities (chunk 1)

| Feature | Status | Details |
|---|---|---|
| College dashboard (`/college/home`) | FULLY IMPLEMENTED | 4 tabs: home, institution, programs, more |
| Institution listing (`/college/institution`) | FULLY IMPLEMENTED | Institution details screen |
| Programs listing (`/college/programs`) | FULLY IMPLEMENTED | Program list under institution |
| College more tab (`/college/more`) | FULLY IMPLEMENTED | Ellipsis menu tab |
| College detail routes beyond settings | NOT IMPLEMENTED | Only `/college/settings` is `implemented: true` |
| College job posting | NOT IMPLEMENTED | No college-specific job posting flow |
| College community feed | NOT IMPLEMENTED | No college-specific feed |
## O. Certificates and Achievements (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Certifications on profile | FULLY IMPLEMENTED | `/profile/certifications` CRUD via sectionApi |
| Achievements on profile | FULLY IMPLEMENTED | `/profile/achievements` CRUD via sectionApi |
| Certificate verification | NOT IMPLEMENTED | No verification UI or API |
| Achievement badges display | FULLY IMPLEMENTED | Visible on profile and in appropriate UI surfaces |
| Digital credentials / verifiable certificates | NOT IMPLEMENTED | No infrastructure |
## N. Quizzes and Assessments (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Quizzes within courses | NOT IMPLEMENTED | No quiz UI or API found |
| Assessment submissions | NOT IMPLEMENTED | No submission flow |
| Quiz scoring | NOT IMPLEMENTED | No scoring logic |
## M. Learning and Courses (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Learning Hub home (`/learn`) | FULLY IMPLEMENTED | Hub with 5 tabs: Home, Lectures, Courses, Upload, Saved |
| Lectures listing (`/learn`) | FULLY IMPLEMENTED | Under Learning Hub home |
| Courses listing (`/learn/courses`) | FULLY IMPLEMENTED | Catalogue of published courses |
| Course detail (`/course/[courseId]`) | FULLY IMPLEMENTED | Course page with curriculum |
| Lecture player (`/lecture/[id]`) | FULLY IMPLEMENTED | Demo lesson preview; real lectures require server ID |
| My Learning (enrolled courses) | FULLY IMPLEMENTED | `/my-learning` detail route with `implemented: true`; reads from `GET /courses/enrollments/mine` |
| Course enrolment | FULLY IMPLEMENTED | `courseEnrollment` query key + enrollment check |
| Course upload (`/learn/upload`) | FULLY IMPLEMENTED | Tab in Learning Hub; `implemented: true` (honest StageScreen — no publishing UI) |
| Saved items in Learning Hub | FULLY IMPLEMENTED | `saved` tab in hub; `implemented: true` (client-side device state, no server route) |
| Course search/filter | NOT IMPLEMENTED | No search UI found |
| Lecture video playback | FRONTEND ONLY | Video player with authenticated media reads; download before play |
| Course publishing from mobile | NOT IMPLEMENTED | No composer/author UI for courses |
## L. Hackathons and Competitions (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Innovation Lab (`/innovation-lab`) | NOT IMPLEMENTED | Route `implemented: false` in candidate detail routes |
| Hackathon/ competition listing | NOT IMPLEMENTED | No UI or API found |
| Competition registration | NOT IMPLEMENTED | No flow |
| Competition details | NOT IMPLEMENTED | No detail screen |
## K. Recruiter Accounts (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Employer dashboard (`/employer/home`) | FULLY IMPLEMENTED | Dashboard tab with company overview |
| Company profile (`/employer/company`) | FULLY IMPLEMENTED | Company details screen |
| Post a job (`/employer/jobs/new`) | NOT IMPLEMENTED | Route `implemented: false`; StageScreen |
| Manage job (`/employer/jobs/[id]`) | NOT IMPLEMENTED | Route `implemented: false` |
| View applicants (`/employer/applicants/[id]`) | NOT IMPLEMENTED | Route `implemented: false` |
| Applicant details | NOT IMPLEMENTED | No UI for applicant management |
| View messages (`/employer/messages`) | NOT IMPLEMENTED | Route `implemented: false` |
| View notifications (`/employer/notifications`) | NOT IMPLEMENTED | Route `implemented: false` |
| Employer settings (`/employer/settings`) | FULLY IMPLEMENTED | Route `implemented: true` |
| Employer job list | NOT IMPLEMENTED | No jobs list UI for employer |
| College workspace (`/college/*`) | COLLEGE TREE | 4 tabs: home, institution, programs, more — all `implemented: true` except college detail routes beyond settings |
## J. Applications and Tracking (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Applications detail route (`/applications`) | PARTIALLY IMPLEMENTED | Route declared in `CANDIDATE_DETAIL_ROUTES` with `implemented: false` |
| View application status | NOT IMPLEMENTED | No UI for tracking application state |
| Application statuses (applied, under_review, shortlisted, interview, offer, hired, rejected, withdrawn) | FULLY IMPLEMENTED | `ApplicationStatus` enum in `src/theme/tokens.ts` with visuals |
| Saved items | FRONTEND ONLY | Learning Hub `saved` tab exists; no server backend for saving posts/jobs |
| Application tracking dashboard | NOT IMPLEMENTED | No dashboard UI |
## I. Jobs and Internships (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Jobs tab (`/jobs`) | PARTIALLY IMPLEMENTED | Tab marked `implemented: false` in navConfig; StageScreen; backend routes exist |
| Job listing with filters | NOT IMPLEMENTED | No job list UI or filtering |
| Job detail screen (`/jobs/[id]`) | NOT IMPLEMENTED | No detail UI; detail route `implemented: false` |
| Apply for job | NOT IMPLEMENTED | No application flow |
| Saved jobs | NOT IMPLEMENTED | No saved/jobs feature |
| Saved tab in Learning Hub | IMPLEMENTED | `LEARNING_HUB_TABS` has `saved` tab with `implemented: true` (but for learning saves, not jobs) |
| Applied jobs tracking | FRONTEND ONLY | Applications detail route exists (`/applications`) but `implemented: false` |
## H. Notifications (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Unread count badge on home bell | FULLY IMPLEMENTED | `useUnreadNotificationCount()` + `NotificationBell` component |
| Notification inbox list | FULLY IMPLEMENTED | `useNotifications()` with list + accept/reject actions |
| Accept connection request from notification | FULLY IMPLEMENTED | Jumps to connections, auto-resolves |
| Reject connection request from notification | FULLY IMPLEMENTED | Same as above |
| Mark notification read (single) | FULLY IMPLEMENTED | `markRead(notification)` via `useNotifications` |
| Mark all notifications read | FULLY IMPLEMENTED | `markAll()` via `useNotifications` |
| Badge: `9+` above nine | FULLY IMPLEMENTED | Honest capping, no growing numbers |
| Badge accessibility label in words | FULLY IMPLEMENTED | `badgeAccessibilityLabel`, `badgeLabel` functions |
| Count invalidation on `notification.created` event | FULLY IMPLEMENTED | Real-time bridge invalidates list + unread count |
| Count correction on app focus (no polling) | FULLY IMPLEMENTED | React Query focus refetch only |
| Notification bell opens `/notifications` | FULLY IMPLEMENTED | `router.push('/notifications')` from `DashboardHeader` |
| Push notification setup (`PushBootstrap`) | FULLY IMPLEMENTED | In root layout, device token stored in `pushDeviceStore` |
| Push unregister on logout | FULLY IMPLEMENTED | Best-effort with 2s timeout |
| Notification priority ordering | NOT IMPLEMENTED | No priority or sorting UI found |
## G. Messaging (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Conversation list with keyset pagination | FULLY IMPLEMENTED | `listConversations(cursor/limit)` via `messages.ts` |
| Open conversation thread | FULLY IMPLEMENTED | `fetchConversation(conversationId)` + `listMessages` |
| Send text message | FULLY IMPLEMENTED | `sendMessage(conversationId, body?)` via `messages.ts` |
| Send image/video message | FULLY IMPLEMENTED | `sendMessage` with `media_id`; attachments enforced by server |
| Mark message read | FULLY IMPLEMENTED | `markConversationRead(conversationId, messageId)` via `messages.ts` |
| Delete own message (tombstone) | FULLY IMPLEMENTED | `deleteMessage(messageId)` — other side sees tombstone |
| Edit own message | FULLY IMPLEMENTED | `editMessage(messageId, body)` — returns canonical row |
| Conversation mute | NOT IMPLEMENTED | No mute UI or API found |
| Conversation archive | NOT IMPLEMENTED | No archive UI or API found |
| Realtime `message.created` event | FULLY IMPLEMENTED | Bridge invalidates conversation + messages keys |
| Realtime `message.updated` event | FULLY IMPLEMENTED | Bridge invalidates message detail keys |
| Message section in employer tree | NOT IMPLEMENTED | `StageScreen` — no mobile caller yet |
| Message section in college tree | NOT IMPLEMENTED | Not yet available |
| Message requests (pending connections) | NOT IMPLEMENTED | No mobile caller for message-request service |
| Message search within conversation | NOT IMPLEMENTED | No search UI found |
| Voice/video call integration | FRONTEND ONLY | Real-time client has `call.incoming/accepted/ended` events; no call screen UI |
## F. Posts, Comments and Reactions (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Create post (composer) | PARTIALLY IMPLEMENTED | `POST /stories` with contentType/caption/mediaId; optimistic not rendered |
| View post in feed | FULLY IMPLEMENTED | Post card with author, caption, media, engagement stats |
| Like/unlike post | NOT IMPLEMENTED | No like/dislike API or UI found |
| Comment on post | FULLY IMPLEMENTED | `postComments(postId)` query key + comment list UI |
| Delete own comment | FULLY IMPLEMENTED | `deleteComment(commentId)` via `usePostComments` |
| Edit own comment | FULLY IMPLEMENTED | `editComment(commentId, newBody)` via `usePostComments` |
| `isDemo` flag on posts | FULLY IMPLEMENTED | Post model has `isDemo` boolean for dev content |
| Comment reaction/emoji | NOT IMPLEMENTED | No emoji reactions found in codebase |
| Post sharing | NOT IMPLEMENTED | No share UI or API found |
| Post report/flag | NOT IMPLEMENTED | No report mechanism found |
| Comment thread tree | NOT IMPLEMENTED | Comments are flat list under each post |
## E. Home Feed (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Community feed (`GET /posts`) | FULLY IMPLEMENTED | Feed screen component, keyset-free pagination via React Query |
| Story row (opportunities) | FULLY IMPLEMENTED | Horizontal scroll with stories from `GET /stories` |
| Create post floating button | PARTIALLY IMPLEMENTED | `CreatePostButton` in home; opens `/add-post` notice (no composer card on home) |
| Feed playback coordinator (video autoplayer) | FULLY IMPLEMENTED | `feedPlayback` coordinator with viewport tracking |
| Story view recording (`POST /stories/{id}/view`) | FULLY IMPLEMENTED | `recordStoryView` API call |
| Story bubbles with unread/viewed rings | FULLY IMPLEMENTED | Blue ring = unread, subtle border = viewed |
| YourStoryButton (+ first circle) | FULLY IMPLEMENTED | Opens `/add-story`, shows caller's avatar |
| Compact Create Post (+) circle beside Your Story | FULLY IMPLEMENTED | Opens `/add-post`, no composer card between Stories and Feed |
| Home dashboard header (menu/search/bell/avatar) | FULLY IMPLEMENTED | `DashboardHeader` with search, bell, avatar |
| Career snapshot below feed | FULLY IMPLEMENTED | Status grid with applications, enrollments, skills |
| Learning section below feed | FULLY IMPLEMENTED | Enrolled courses carousel |
| Quick actions row | FULLY IMPLEMENTED | Quick action chips with soon-tag for pending items |
| No greeting block (design decision) | FULLY IMPLEMENTED | Removed per product decision so story row sits under chrome |
| Feed has no composer of its own | FULLY IMPLEMENTED | Composer only in add-post flow |
## D. Professional Networking (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Send connection request | FULLY IMPLEMENTED | `sendConnectionRequest(userId)` via `connections.ts` |
| Accept connection request | FULLY IMPLEMENTED | `acceptConnection(connectionId)` via `connections.ts` |
| Decline connection request | FULLY IMPLEMENTED | `declineConnection(connectionId)` via `connections.ts` |
| Cancel outgoing request | FULLY IMPLEMENTED | `cancelConnection(connectionId)` via `connections.ts` |
| Remove accepted connection | FULLY IMPLEMENTED | `removeConnection(connectionId)` via `connections.ts` |
| List connections with status filter | FULLY IMPLEMENTED | `listConnections(status?)` via `connections.ts` |
| Conversation list (`GET /conversations`) | FULLY IMPLEMENTED | Keyset pagination, 50 per page, via `messages.ts` |
| Open conversation with user | FULLY IMPLEMENTED | `openConversation(userId)` — requires connection |
| Send message in conversation | FULLY IMPLEMENTED | `sendMessage(conversationId, body/media)` via `messages.ts` |
| Mark conversation read | FULLY IMPLEMENTED | `markConversationRead(conversationId, messageId)` via `messages.ts` |
| Edit own message | FULLY IMPLEMENTED | `editMessage(messageId, body)` via `messages.ts` |
| Delete own message (tombstone) | FULLY IMPLEMENTED | `deleteMessage(messageId)` via `messages.ts` |
| List messages with keyset pagination | FULLY IMPLEMENTED | `listMessages(conversationId, cursor/since/limit)` via `messages.ts` |
| Conversation members | FULLY IMPLEMENTED | `Conversation.members` with `UserSummary` |
| Conversation last message + unread count | FULLY IMPLEMENTED | `Conversation.last_message` + `unread_count` |
| Message attachments (image/video) | FULLY IMPLEMENTED | `MessageAttachment` kind enforced by server |
| Message editing timestamp | FULLY IMPLEMENTED | `edited_at` re-derived by server on PATCH |
| Message anti-enumeration (404 for non-author) | FULLY IMPLEMENTED | Delete/edit return 404 for non-author |
| Realtime `message.created` event | FULLY IMPLEMENTED | Bridge invalidates conversation query keys |
| Realtime `message.updated` event | FULLY IMPLEMENTED | Bridge invalidates message detail keys |
| Realtime `conversation.read` event | FULLY IMPLEMENTED | Bridge narrows read state invalidation |
| Message section in employer tree | NOT IMPLEMENTED | Employer messages route is `StageScreen` |
| Message section in college tree | NOT IMPLEMENTED | Not yet available |
| Message requests (pending connections) | NOT IMPLEMENTED | No mobile caller for message-request service |
## C. Public Profiles (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Public profile screen (`/user/[id]`) | FULLY IMPLEMENTED | Renders another user's profile without edit controls |
| Profile lookup by query | FULLY IMPLEMENTED | `GET /users/lookup?query=` with PeopleSearchResults |
| Public profile avatar | FULLY IMPLEMENTED | Loaded via `authenticatedImageSource` with bearer token |
| Public profile skills section | PARTIALLY IMPLEMENTED | Visible but may have limited edit capability |
| Public profile certificates/achievements | PARTIALLY IMPLEMENTED | Display-only, no edit controls |
| Search people by name/@username | FULLY IMPLEMENTED | Skill catalogue + people search in DashboardHeader |
| Search skills by name | FULLY IMPLEMENTED | `searchSkillCatalog` API + results in header search |
## B. Student Profiles (chunk 1)

| Feature | Status | Details |
|---|---|---|
| Profile aggregate (`GET /profile`) | FULLY IMPLEMENTED | Single round-trip returns identity + all sections + preferences + privacy + completeness |
| Profile completeness percentage | FULLY IMPLEMENTED | Server-derived from `GET /profile/completeness`, displayed as 8px track bar |
| Skills CRUD (add/update/remove) | FULLY IMPLEMENTED | `fetchMySkills`, `addSkill`, `updateSkill`, `removeSkill` via `profile.ts` |
| Education CRUD | FULLY IMPLEMENTED | Shared `sectionApi` with list/create/patch/remove |
| Experience CRUD | FULLY IMPLEMENTED | Shared `sectionApi` with list/create/patch/remove |
| Projects CRUD | FULLY IMPLEMENTED | Shared `sectionApi` with list/create/patch/remove |
| Certifications CRUD | FULLY IMPLEMENTED | Shared `sectionApi` with list/create/patch/remove |
| Achievements CRUD | FULLY IMPLEMENTED | Shared `sectionApi` with list/create/patch/remove |
| Privacy settings (`profile/privacy`) | FULLY IMPLEMENTED | `fetchPrivacy`, `replacePrivacy` with 5 writable fields |
| Preferences (`profile/preferences`) | FULLY IMPLEMENTED | `fetchPreferences`, `replacePreferences` with work modes/employment/locations |
| Profile photo upload | FULLY IMPLEMENTED | `uploadProfilePhoto` with raw body progress, `deleteProfilePhoto` |
| Avatar rendering with authenticated source | FULLY IMPLEMENTED | `Avatar` component uses `authenticatedImageSource()` |

| Feature | Status | Details |
|---|---|---|
| Login with email/password | FULLY IMPLEMENTED | `POST /auth.login`, token stored in secure store, session resolves via `/auth/me` |
| Signup with name/email/password/phone/role | FULLY IMPLEMENTED | `POST /auth.signup`, role determines authenticated tree |
| Password rules (min 8, max 128, ≥1 letter, ≥1 digit) | FULLY IMPLEMENTED | Validated on backend (`apps/api/app/schemas/auth.py`), tested in `src/lib/passwordRules.ts` |
| Logout with push unregister | FULLY IMPLEMENTED | Best-effort unregister with 2s timeout, then clear token |
| Session loading state | FULLY IMPLEMENTED | `loading -> authenticated | unauthenticated | forbidden` state machine |
| Realtime socket on sign-in | FULLY IMPLEMENTED | Opened on `authenticated`, closed on `logout`/`unauthenticated` |
| Session error retry (`retrySession`) | FULLY IMPLEMENTED | Exposed on context for cold-start retry |
| Password reset flow | FRONTEND ONLY | `/reset-password` route exists; backend endpoint not verified in mobile API |
| Email verification | NOT IMPLEMENTED | No `/auth/verify` or similar endpoint found in mobile API module |
| Account deletion | NOT IMPLEMENTED | No endpoint or UI found |
| Password change | NOT IMPLEMENTED | No API module or UI found |
| Email/social login (Google, Apple) | NOT IMPLEMENTED | No API modules or UI found |

## Legend
- **FULLY IMPLEMENTED AND VERIFIED** — UI, API, and backend all working
- **IMPLEMENTED BUT NEEDS IMPROVEMENT** — Works but has bugs, missing edge cases, or poor UX
- **PARTIALLY IMPLEMENTED** — Some features work, others don't
- **FRONTEND ONLY** — UI exists but no backend API
- **BACKEND ONLY** — API exists but no frontend caller
- **BROKEN** — Feature was implemented but doesn't work currently
- **NOT IMPLEMENTED** — Not started yet

---

## A. Authentication and Account Management (chunk 1)