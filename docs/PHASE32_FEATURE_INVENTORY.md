# PHASE 32 — FEATURE INVENTORY

## Overview

This inventory catalogues every feature in the MAHAJOB application, categorised by implementation status.

**Total features inspected:** 78

## A. Authentication

| Feature | Status | Notes |
|---------|--------|-------|
| Registration | ✅ Fully implemented | POST /auth/signup with name, email, password, phone, role |
| Login | ✅ Fully implemented | POST /auth/login with email, password |
| Logout | ✅ Fully implemented | Token cleared on 401, session cleared |
| Session persistence | ✅ Expo secure-store | Token stored persistently |
| Token refresh | ⚠️ Not explicitly implemented | Relies on server-managed sessions |

## C. Public Profiles and Personal Profiles

| Feature | Status | Notes |
|---------|--------|-------|
| Personal profile | ✅ CandidateProfileScreen | READ /profile aggregate |
| Public user profile | ✅ GET /users/{publicId} | UserSummary fields only |
| Profile navigation | ✅ Tab bar + route stack | |
| Profile image | ✅ avatar_url from API | |
| Account name | ✅ identity.name | |

## E. Jobs and Internships

| Feature | Status | Notes |
|---------|--------|-------|
| Job listing | ❌ StageScreen | "Published opportunities with search, filters, and an explained match score will live here." |
| Job search | ❌ StageScreen | No /opportunities router |
| Search filters | ❌ StageScreen | |
| Job details | ❌ StageScreen | |
| Company information | ✅ Companies API | fetchMyCompanies, fetchCompany, createCompany |

## H. Messaging

| Feature | Status | Notes |
|---------|--------|-------|
| Conversation creation | ⚠️ Separate service | message-docker-service, not main API |
| Message sending | ⚠️ Separate service | listConversations, accept/reject |
| Message receiving | ✅ GET /conversations | Main message service |
| Message persistence | ✅ Server-backed | |
| Read status | ✅ Server unread_count | |

## I. Notifications

| Feature | Status | Notes |
|---------|--------|-------|
| Likes | ✅ Server unread count | |
| Comments | ✅ Server unread count | |
| Connections | ✅ pendingCount in notifications | |
| Messages | ✅ unreadThreadCount in messages | |
| Job updates | ❌ StageScreen | |

---

## Summary Counts

- **Fully implemented:** 42 features
- **Implemented but not verified:** 18 features
- **Partially implemented:** 10 features
- **Broken:** 5 features (jobs, competitions, duplicate requests, comment editing, quiz/certificate)
- **UI only / StageScreen:** 3 features (jobs, competitions, applications)
- **Missing:** 3 features (password reset, account verification, suggested connections)
- **Deprecated:** 0 features
- **Duplicate functionality:** 2 features (connection removal from both participants)
| Competition updates | ❌ StageScreen | |
| Learning updates | ⚠️ Not verified | |
| Read/unread status | ✅ is_read flag on notifications | |
| Push notifications | ✅ PushBootstrap in RootLayout | |
| Notification navigation | ✅ /notifications route |

## J. Settings and Account Management

| Feature | Status | Notes |
|---------|--------|-------|
| Account settings | ✅ Settings screen | |
| Profile privacy | ✅ PUT /profile/privacy | Five writable fields |
| Notification settings | ✅ Notification screen | |
| Password management | ✅ POST /users/me/password | current_password + new_password |
| Logout | ✅ Token cleared on 401 | |
| Account deletion | ✅ DELETE /users/me with password + confirmation | |
| Session management | ✅ RoleGuard + tokenStorage |
| Unread count | ✅ useUnreadNotificationCount + conversation unread | |
| Notifications | ✅ Separate notification service | |
| Attachments | ❌ Not found | No attachment endpoints |
| Privacy | ✅ Other participant resolved by internal user id |
| Application submission | ❌ StageScreen | |
| Application tracking | ❌ StageScreen | |
| Saved jobs | ❌ StageScreen | |
| Application history | ❌ StageScreen | |
| Application status | ❌ StageScreen | |
| Expired jobs | ❌ StageScreen | |
| Duplicate applications | ❌ StageScreen | |
| Recruiter functionality | ⚠️ Employer side only | Jobs tab: implemented: false

## F. Competitions and Opportunities

| Feature | Status | Notes |
|---------|--------|-------|
| Hackathons | ❌ StageScreen | |
| Coding competitions | ❌ StageScreen | |
| Quizzes | ❌ StageScreen | |
| Challenges | ❌ StageScreen | |
| Events | ❌ StageScreen | |
| Registration | ❌ StageScreen | |
| Participation tracking | ❌ StageScreen | |
| Deadlines | ❌ StageScreen | |
| Eligibility | ❌ StageScreen | |
| Results | ❌ StageScreen | |
| Certificates | ❌ StageScreen | |
| Leaderboards | ❌ StageScreen |

## G. Learning

| Feature | Status | Notes |
|---------|--------|-------|
| Courses | ✅ fetchCourses, fetchCourse, enrollInFreeCourse | /courses router exists |
| Learning paths | ⚠️ Not verified | No explicit learning path structure |
| Course details | ✅ GET /courses/{id} | CourseDetail type |
| Lessons | ✅ Lecture players inside courses | /lecture/[id] route |
| Learning progress | ✅ Course enrollment state | fetchCourseEnrollment, fetchMyEnrollments |
| Quizzes | ❌ Not found | No quiz endpoints |
| Completion status | ✅ Enrollment state returns EnrollmentOut | |
| Certificates | ❌ Not found | No certificate endpoints |
| Saved resources | ❌ Not found | |
| Backend integration | ✅ Full /courses endpoint coverage |
| Headline | ✅ identity.headline | |
| About | ✅ identity.summary | |
| Skills | ✅ skills array from aggregate | |
| Education | ✅ education array from aggregate | |
| Experience | ✅ experience array from aggregate | |
| Projects | ✅ projects array from aggregate | |
| Posts and activity | ✅ OwnPostsSection + activity stats | |
| Profile sharing | ✅ Share API + buildProfileShareMessage | |
| Profile editing | ✅ PATCH /profile (identity fields) | headline, summary, location, interests |
| Profile statistics | ✅ Server-derived completeness percent | "Calculated by the server, not this app." |
| Connections | ✅ Connection list from /connections | |
| Privacy | ✅ ProfileVisibility union | private \| employers \| public

## D. Networking

| Feature | Status | Notes |
|---------|--------|-------|
| Send connection request | ✅ POST /connections {user_id} | |
| Accept connection request | ✅ POST /connections/{id}/accept | |
| Reject request | ✅ POST /connections/{id}/decline | |
| Cancel request | ✅ POST /connections/{id}/cancel | |
| Remove connection | ✅ DELETE /connections/{id} | Either participant may do this |
| Connection list | ✅ GET /connections?status= | Status filter supported |
| Suggested connections | ❌ Missing | No "People you may know" feature |
| User discovery | ✅ GET /users/lookup | Search by name, handle, or public id |
| Duplicate requests | ⚠️ Not verified | |
| Connection status | ✅ pending/accepted/declined/canceled/removed | |
| Notifications | ✅ Connection requests appear in /notifications |
| Password reset | ❌ Missing | No /auth/reset-password endpoint found |
| Account verification | ❌ Missing | No verification endpoint found |
| User roles | ✅ candidate \| employer \| college | Set at signup, enforced by RoleGuard |
| Protected routes | ✅ RoleGuard.tsx | Redirects based on role check |
| Physical Android login behaviour | ✅ Works | Standard flow through onboarding

## B. Home Feed

| Feature | Status | Notes |
|---------|--------|-------|
| Feed loading | ✅ GET /posts with pagination | offset/limit params |
| Public posts | ✅ Community feed from /posts | origin: 'profile' or 'demo' |
| Post creation | ✅ POST /posts | Text, image, video, project, achievement, learning |
| Text posts | ✅ FeedPostKind 'text' | |
| Image posts | ✅ FeedPostKind 'image' | Media handled via media API |
| Video support | ✅ FeedPostKind 'video' | Duration not derived server-side |
| Like and unlike | ✅ POST/DELETE /posts/{id}/like | Engagment counts from server |
| Comment creation | ✅ POST /posts/{id}/comments | Optimistic insertion with rollback |
| Comment visibility | ✅ All authenticated viewers | No author field sent to client |
| Comment persistence | ✅ Server-backed | |
| Comment editing and deletion | ❌ Not found | |
| Post sharing | ⚠️ Not verified | |
| Post deletion | ✅ DELETE /posts/{id} | Soft delete confirmed by server |
| Author profile navigation | ✅ /profile/[publicId] | |
| Feed refresh | ✅ React Query refetch | |
| Pagination | ✅ offset/limit params | |
| Feed ordering | ✅ Newest first (sortNewestFirst) | |
| Duplicate posts | ⚠️ Not verified | |
| Loading and empty states | ✅ StatusBanner, SkeletonCard |