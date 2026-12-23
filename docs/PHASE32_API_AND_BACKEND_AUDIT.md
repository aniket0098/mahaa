# PHASE 32 — API AND BACKEND AUDIT

## Overview

Mapping of frontend components → API services → backend routes → business logic → database.

## Section A: Authentication API

| Frontend Component | API Service | Backend Route | Business Logic | Database |
|-------------------|-------------|---------------|---------------|----------|
| Signup screen | src/api/auth.ts | POST /auth/signup | apps/api/app/api/v1/endpoints/auth.py | users table |
| Login screen | src/api/auth.ts | POST /auth/login | Same as above | users table |
## Section B: Feed API

| Frontend Component | API Service | Backend Route | Business Logic | Database |
|-------------------|-------------|---------------|---------------|----------|
| CommunityFeed | src/api/posts.ts | GET /posts | apps/api/app/api/v1/endpoints/posts.py | posts table |
| Post creation | src/api/posts.ts | POST /posts | Same as above | posts table |
## Section C: Profile API

| Frontend Component | API Service | Backend Route | Business Logic | Database |
|-------------------|-------------|---------------|---------------|----------|
| Profile screen | src/api/profile.ts | GET /profile | apps/api/app/api/v1/endpoints/profile.py | profile tables |
| Profile completeness | src/api/profile.ts | GET /profile/completeness | Same as above | completeness table |
## Section D: Connections API

| Frontend Component | API Service | Backend Route | Business Logic | Database |
|-------------------|-------------|---------------|---------------|----------|
| Connection list | src/api/connections.ts | GET /connections | apps/api/app/api/v1/endpoints/connections.py | connections table |
| Send request | src/api/connections.ts | POST /connections | Same as above | connections table |
## Section E: Companies API

| Frontend Component | API Service | Backend Route | Business Logic | Database |
|-------------------|-------------|---------------|---------------|----------|
| Company screen | src/api/company.ts | GET /companies/mine | apps/api/app/api/v1/endpoints/companies.py | companies table |
| Create company | src/api/company.ts | POST /companies | Same as above | companies table |
## Section F: Courses API

| Frontend Component | API Service | Backend Route | Business Logic | Database |
|-------------------|-------------|---------------|---------------|----------|
| Course list | src/api/courses.ts | GET /courses | apps/api/app/api/v1/endpoints/courses.py | courses table |
| Course detail | src/api/courses.ts | GET /courses/{id} | Same as above | courses table |
## Section G: Media API

| Frontend Component | API Service | Backend Route | Business Logic | Database |
|-------------------|-------------|---------------|---------------|----------|
| Upload profile photo | src/api/media.ts | PUT /users/me/photo | apps/api/app/api/v1/endpoints/media.py | media table |
| Delete profile photo | src/api/media.ts | DELETE /users/me/photo | Same as above | media table |
## Section H: Notifications API

| Frontend Component | API Service | Backend Route | Business Logic | Database |
|-------------------|-------------|---------------|---------------|----------|
| Notifications list | src/features/notifications/useNotifications.ts | GET /notifications | apps/api/app/api/v1/endpoints/notifications.py | notifications table |
| Unread count | src/features/notifications/useNotifications.ts | GET /notifications/unread-count | Same as above | notifications table |
## Section I: Stories API

| Frontend Component | API Service | Backend Route | Business Logic | Database |
|-------------------|-------------|---------------|---------------|----------|
| Story list | src/api/stories.ts | GET /stories | apps/api/app/api/v1/endpoints/stories.py | stories table |
| Story detail | src/api/stories.ts | GET /stories/{id} | Same as above | stories table |
## Section J: Users API (Discovery)

| Frontend Component | API Service | Backend Route | Business Logic | Database |
|-------------------|-------------|---------------|---------------|----------|
| User lookup | src/api/users.ts | GET /users/lookup | apps/api/app/api/v1/endpoints/users.py | users table |
| Public profile | src/api/users.ts | GET /users/{publicId} | Same as above | users table |
| Username availability | src/api/users.ts | GET /users/me/username/availability | Same as above | users table |

---
| Record view | src/api/stories.ts | POST /stories/{id}/view | Same as above | stories table |
| Create story | src/api/stories.ts | POST /stories | Same as above | stories table |
| Delete story | src/api/stories.ts | DELETE /stories/{id} | Same as above | stories table |

---
| Mark read | src/features/notifications/useNotifications.ts | POST /notifications/{id}/read | Same as above | notifications table |
| Mark all read | src/features/notifications/useNotifications.ts | POST /notifications/mark-all-read | Same as above | notifications table |

---
| Upload document | src/api/media.ts | POST /media | Same as above | media table |
| Fetch media limits | src/api/media.ts | GET /media | Same as above | media table |
| Fetch my uploads | src/api/media.ts | GET /media/mine | Same as above | media table |
| Delete media | src/api/media.ts | DELETE /media/{id} | Same as above | media table |

---
| Course enrollment | src/api/courses.ts | POST /courses/{id}/enrollment | Same as above | enrollments table |
| My enrollments | src/api/courses.ts | GET /courses/enrollments/mine | Same as above | enrollments table |

---
| Company detail | src/api/company.ts | GET /companies/{id} | Same as above | companies table |
| Company members | src/api/company.ts | GET /companies/{id}/members | Same as above | company_members table |
| Invite member | src/api/company.ts | POST /companies/{id}/members | Same as above | company_members table |
| Update member | src/api/company.ts | PATCH /companies/{id}/members/{memberId} | Same as above | company_members table |
| Remove member | src/api/company.ts | DELETE /companies/{id}/members/{memberId} | Same as above | company_members table |

---
| Accept request | src/api/connections.ts | POST /connections/{id}/accept | Same as above | connections table |
| Decline request | src/api/connections.ts | POST /connections/{id}/decline | Same as above | connections table |
| Cancel request | src/api/connections.ts | POST /connections/{id}/cancel | Same as above | connections table |
| Remove connection | src/api/connections.ts | DELETE /connections/{id} | Same as above | connections table |

---
| Profile privacy | src/api/profile.ts | PUT /profile/privacy | Same as above | privacy table |
| Profile skills | src/api/profile.ts | GET/POST/PATCH/DELETE /profile/skills | Same as above | skills table |
| Profile education | src/api/profile.ts | GET/POST/PATCH/DELETE /profile/education | Same as above | education table |
| Profile experience | src/api/profile.ts | GET/POST/PATCH/DELETE /profile/experience | Same as above | experience table |
| Profile projects | src/api/profile.ts | GET/POST/PATCH/DELETE /profile/projects | Same as above | projects table |
| Profile certifications | src/api/profile.ts | GET/POST/PATCH/DELETE /profile/certifications | Same as above | certifications table |
| Profile achievements | src/api/profile.ts | GET/POST/PATCH/DELETE /profile/achievements | Same as above | achievements table |
| Profile updates | src/api/profile.ts | PATCH /profile | Same as above | identity table |

---
| Post like/unlike | src/api/posts.ts | POST/DELETE /posts/{id}/like | Same as above | posts table |
| Comment creation | src/api/posts.ts | POST /posts/{id}/comments | Same as above | comments table |
| Comment deletion | ❌ Not in API | DELETE /posts/{id}/comments/{commentId} | Not implemented | comments table |
| Post deletion | src/api/posts.ts | DELETE /posts/{id} | Same as above | posts table |
| My posts | src/api/posts.ts | GET /posts/mine | Same as above | posts table |

---
| Profile screen | src/api/users.ts | GET /users/me | apps/api/app/api/v1/endpoints/users.py | users table |
| Password change | src/api/users.ts | POST /users/me/password | Same as above | users table |
| Account deletion | src/api/users.ts | DELETE /users/me | Same as above | users table |
| Profile privacy | src/api/profile.ts | PUT /profile/privacy | Same as above | privacy table |

---
---