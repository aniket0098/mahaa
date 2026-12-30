# Phase 39 - Home Page Transformation Report

## A. Audit findings

The candidate home route already had real profile, stories, feed, search,
notifications and role navigation. The main honesty defect was demo story/feed
content being merged into live hooks. The backend had basic active story
publication/view/delete behavior and complete post engagement behavior, but the
story lifecycle stopped at active view/delete.

## B. Design changes

- Kept the existing compact header and coherent story/feed hierarchy.
- Added native pull-to-refresh for profile, stories and feed data.
- Removed demo story/feed records from live hook composition.
- Kept all live UI on existing MahaJob semantic design tokens.
- Added owner-only story overflow actions for archive and viewer lists.

## C. Features implemented

- Live-only story tray: API rows only.
- Live-only community feed: `/posts` rows only.
- Pull-to-refresh.
- Story owner inventory.
- Story archive.
- Story restoration with a fresh expiry.
- Story viewer list with timestamps.
- Owner-only server authorization for archive/restore/viewer operations.

## D. Stories lifecycle

- Creation: existing image/video/text composer and secure media upload remain.
- Upload: existing media upload validation and progress remain.
- Publishing: existing `POST /stories` remains.
- Viewing: existing full-screen viewer and idempotent view recording remain.
- Closing/reopening: existing close animation and route behavior remain.
- View tracking: idempotent `(story_id, viewer_id)` database identity remains.
- Archive: `POST /stories/{id}/archive`, owner-only.
- Restoration: `POST /stories/{id}/restore`, owner-only, 24-hour new expiry.
- Deletion: existing hard-delete owner-only route remains.
- Reactions/replies: deferred; no existing story reaction/reply model or API.
- Privacy: existing public-to-authenticated V1 behavior remains; no frontend
 -only ACL was invented.

## E. Backend changes

- Added owner inventory in `backend/app/api/v1/endpoints/stories.py`.
- Added owner archive, restore and viewer routes.
- Added owner lookup and view-list service logic in
  `backend/app/services/stories.py`.
- Added `StoryViewerOut` to `backend/app/schemas/stories.py`.
- No new migration was created.

## F. Database changes

- No database schema change was required for the implemented lifecycle routes.
- Existing `stories.status`, `expires_at` and `story_views` support archive,
  restore and viewer listing.
- PostgreSQL execution was unavailable.
- Alembic migration graph remains blocked by the pre-existing missing revision.

## G. Frontend changes

- [src/features/stories/useStoryList.ts](../src/features/stories/useStoryList.ts)
- [src/features/feed/useFeedPosts.ts](../src/features/feed/useFeedPosts.ts)
- [src/features/feed/CommunityFeed.tsx](../src/features/feed/CommunityFeed.tsx)
- [src/app/(candidate)/home.tsx](../src/app/(candidate)/home.tsx)
- [src/api/stories.ts](../src/api/stories.ts)
- [src/features/stories/StoryViewer.tsx](../src/features/stories/StoryViewer.tsx)

## H. Realtime changes

- Existing story publication realtime remains unchanged.
- No new reaction/reply/viewer channels were invented.
- Story archive/restore/viewer changes use REST and cache invalidation.

## I. Testing

Baseline:

- `npm run typecheck`: passed.
- `python -m compileall -q backend/app`: passed.
- Full `npm test -- --reporter=dot`: 97 failed, 1219 passed, 59 skipped.
- Backend pytest: unavailable because `pytest` was not installed in the active
  Python environment.

Post-change:

- `npm run typecheck`: passed.
- `python -m compileall -q backend/app`: passed.
- Focused feed isolation test: 12 passed.
- Focused demo isolation test: 11 passed.
- Focused story viewer wiring test: 30 passed.
- Targeted backend story/feed pytest: 154 skipped because PostgreSQL was
  unavailable; no database-backed pass is claimed.
- Full and focused suites remain affected by pre-existing 97 frontend failures.

## J. Three quality reviews

### Engineering and architecture

- Preserved centralized API, React Query and route trees.
- Removed demo data at the composition source rather than hiding it in UI.
- No second HTTP client or disconnected mock search/feed source was introduced.
- Fixed profile/feed independence and pull-to-refresh reset behavior.
- Fixed real post author connection targeting on video cards.
- Fixed story tray and viewer network-error distinctions.

### Security and data integrity

- Archive, restore and viewer lookup use server-side JWT ownership checks.
- Other users receive the story-not-found response rather than an existence leak.
- Restore resets only expiry/status and preserves the original created-at time.
- Platform story creation is restricted to `ADMIN` and `COLLEGE` accounts at both
  route and service layers.
- Story privacy/reactions/replies remain deferred rather than faked.

### Product and UX

- Live rows now produce honest loading, empty and error states.
- Pull-to-refresh covers the page.
- Owner actions use persistent inline/persistent modal errors.
- Dedicated archived-story management UI remains a later-stage screen.

## K. Remaining blockers

- PostgreSQL unavailable.
- Alembic graph blocked by missing historical migration.
- No pytest package in the active Python environment.
- Story reaction/reply/privacy models require migrations and were not guessed.
- Physical device verification was not performed.

## L. Final status

- Implementation status: partial Stage 39 core transformation completed; story
  reactions, replies and custom privacy are deferred.
- Automated verification status: typecheck and backend compilation pass; frontend
  full suite retains baseline failures.
- Database verification status: not verified.
- Device verification status: not performed.
