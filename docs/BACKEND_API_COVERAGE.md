# MAHAJOB — Backend API Coverage (Part 1)

## Authentication Endpoints

| Mobile Module | Backend Endpoint | Status |
|---|---|---|
| `src/api/auth.ts`: `signup` | `POST /auth/signup` | FULL |
| `src/api/auth.ts`: `login` | `POST /auth/login` | FULL |
| `src/api/auth.ts`: `fetchPrincipal` | `GET /auth/me` | FULL |

## Stories Endpoints

| Mobile Module | Backend Endpoint | Status |
|---|---|---|
| `src/api/stories.ts`: `fetchStories` | `GET /stories?page&page_size` | FULL |
| `src/api/stories.ts`: `fetchStory` | `GET /stories/{id}` | FULL |
| `src/api.stories.ts`: `recordStoryView` | `POST /stories/{id}/view` | FULL |
| `src/api.stories.ts`: `createStory` | `POST /stories` | FULL (Phase 12) |
| `src/api.stories.ts`: `deleteStory` | `DELETE /stories/{id}` | FULL |

## Connections Endpoints

| Mobile Module | Backend Endpoint | Status |
|---|---|---|
| `src/api/connections.ts`: `listConnections` | `GET /connections?status=` | FULL |
| `src/api.connections.ts`: `sendConnectionRequest` | `POST /connections` | FULL |
| `src/api.connections.ts`: `acceptConnection` | `POST /connections/{id}/accept` | FULL |
| `src/api.connections.ts`: `declineConnection` | `POST /connections/{id}/decline` | FULL |
| `src/api.connections.ts`: `cancelConnection` | `POST /connections/{id}/cancel` | FULL |

## Messaging Endpoints

| Mobile Module | Backend Endpoint | Status |
|---|---|---|
| `src/api.messages.ts`: `listConversations` | `GET /conversations?cursor&limit` | FULL |
| `src/api.messages.ts`: `openConversation` | `POST /conversations` (with `user_id`) | FULL |
| `src/api.messages.ts`: `fetchConversation` | `GET /conversations/{id}` | FULL |
| `src/api.messages.ts`: `listMessages` | `GET /conversations/{id}/messages?cursor&since&limit` | FULL |
| `src/api.messages.ts`: `sendMessage` | `POST /conversations/{id}/messages` | FULL |

## Notifications Endpoints

| Mobile Module | Backend Endpoint | Status |
|---|---|---|
| `GET /notifications/unread-count` | `GET /notifications/unread-count` | FULL |
| Notification inbox list | `GET /notifications` | FULL (via `listNotifications`) |
| `markAllNotificationsRead` | Implemented in `useNotifications` hook | FULL |
| `src/api.messages.ts`: `markConversationRead` | `POST /conversations/{id}/read` | FULL |
| `src/api.messages.ts`: `deleteMessage` | `DELETE /messages/{id}` | FULL |

## Media Endpoints

| Mobile Module | Backend Endpoint | Status |
|---|---|---|
| `uploadProfilePhoto` | `PUT /users/me/photo?kind=image` | FULL |
| `deleteProfilePhoto` | `DELETE /users/me/photo` | FULL |
| `uploadDocument` | `POST /media` (raw body) | FULL |
| `fetchMediaLimits` | `GET /media` | FULL |
| `fetchMyUploads` | `GET /media/mine` | FULL |

## Post & Comment Endpoints

| Mobile Module | Backend Endpoint | Status |
|---|---|---|
| Community feed (`GET /posts`) | Verified — feed queries exist in queryKeys | FULL |
| `postComments` (`GET /posts/{id}/comments`) | Query key exists | FULL |
| Create post | `POST /stories` (not `/posts`) | FULL — stories API |
| No `POST /posts` endpoint | Correct — community feed uses stories model | — |
| `deleteMedia` | `DELETE /media/{id}` | FULL |

## Career/Learning Endpoints

| Mobile Module | Backend Endpoint | Status |
|---|---|---|
| `courses` query key | `GET /courses` (public catalogue) | FULL |
| `course` detail | `GET /courses/{id}` | FULL |
| `courseEnrollment` | `GET /courses/{id}/enrollment` | FULL (via `myEnrollments` key) |
| `myEnrollments` | `GET /courses/enrollments/mine` | FULL |
| Lecture player | Server-side lecture ID + media auth | FULL |

## Job & Application Endpoints

| Mobile Module | Backend Endpoint | Status |
|---|---|---|
| Jobs tab (`/jobs`) | Backend routes exist; no mobile caller | BACKEND ONLY |
| Application detail (`/applications`) | Route declared; `implemented: false` | BACKEND ONLY |
| Employer post job | Backend endpoint exists; no mobile caller | BACKEND ONLY |
| Employer manage job | Backend endpoint exists; no mobile caller | BACKEND ONLY |
| Employer applicants | Backend endpoint exists; no mobile caller | BACKEND ONLY |

## College Endpoints

| Mobile Module | Backend Endpoint | Status |
|---|---|---|
| `GET /college/home` | College tree exists | FULL |
| `GET /college/institution` | College tree exists | FULL |
| `GET /college/programs` | College tree exists | FULL |
| `GET /college/more` | College tree exists | FULL |
| `GET /college/settings` | College detail route | FULL |

## Realtime / WebSocket Events

| Event Type | Direction | Status |
|---|---|---|
| `connection.opened` | Server → Client | FULL |
| `connection.closed` | Server → Client | FULL |
| `system.ping` | Server ↔ Client | FULL |
| `system.error` | Server → Client | FULL |
| `message.created` | Server → Client | FULL |

## API Error Code Coverage

| Code | Meaning | Usage in Mobile |
|---|---|---|
| `bad_request` | 400 | `API_ERROR_CODES.badRequest` |
| `validation_error` | 422 | `API_ERROR_CODES.validationError` |
| `not_authenticated` | 401 | `API_ERROR_CODES.notAuthenticated` |
| `invalid_credentials` | 401 | `API_ERROR_CODES.invalidCredentials` |
| `forbidden` | 403 | `API_ERROR_CODES.forbidden` |

## Endpoints Without Mobile Caller (BACKEND ONLY)

These backend endpoints exist but have no mobile API module caller yet. They render as `StageScreen` in the app:

1. `GET /jobs` / job listing — no mobile `jobs.ts` module
2. `POST /employer/jobs/new` — job creation for employer
3. `GET /employer/jobs/[id]` — manage job detail
4. `GET /employer/applicants/[id]` — applicant details
5. `GET /employer/messages` — employer messages inbox
6. `GET /employer/notifications` — employer notifications
7. `GET /innovation-lab` — innovation lab listing
8. Messaging `messageRequests` service — separate service, no mobile caller
9. College detail routes beyond `/settings`

---
*End of Backend API Coverage*
| `not_found` | 404 | `API_ERROR_CODES.notFound` |
| `conflict` | 409 | `API_ERROR_CODES.conflict` |
| `unprocessable` | 422 | `API_ERROR_CODES.unprocessable` |
| `rate_limited` | 429 | `API_ERROR_CODES.rateLimited` |
| `service_unavailable` | 503 | `API_ERROR_CODES.serviceUnavailable` |
| `internal_error` | 500 | `API_ERROR_CODES.internalError` |
| `network_error` | — | Client-side |
| `timeout` | — | Client-side |
| `aborted` | — | Client-side |
| `invalid_response` | — | Client-side |
| `message.updated` | Server → Client | FULL |
| `conversation.read` | Server → Client | FULL |
| `notification.created` | Server → Client | FULL |
| `post.created` | Server → Client | FULL |
| `post.updated` | Server → Client | FULL |
| `post.deleted` | Server → Client | FULL |
| `story.created` | Server → Client | FULL |
| `call.incoming` | Server → Client (callee) | FULL |
| `call.accepted` | Server → Client (caller) | FULL |
| `call.ended` | Server → Client (both) | FULL |
| Other college detail routes | Only settings implemented | BACKEND ONLY |
| Course upload | No mobile publisher endpoint | BACKEND ONLY |
| `authenticatedImageSource` | `GET /media/{id}` (bytes, authRequired) | FULL |
| `loadPlayableVideoUri` | `GET /media/{id}` then download to cache | FULL |
| `src/api.messages.ts`: `editMessage` | `PATCH /messages/{id}` | FULL |
| `src/api.connections.ts`: `removeConnection` | `DELETE /connections/{id}` | FULL |