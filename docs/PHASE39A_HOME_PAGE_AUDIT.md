# Phase 39A - Home Page Audit

## Repository state

- Inspected branch `main` and the dirty working tree.
- Stage 38 changes in messaging, profile, notifications, realtime, groups and privacy were preserved.
- The repository is MahaJob in the mobile app and FastAPI backend, not an Academia tree.
- The mobile architecture is Expo Router + React Query + a centralized API client.
- The migration graph is already blocked by missing historical revision
  `b2c3d4e5f6a7_phase_26b_saved_items_unique`; no migration was modified to hide that blocker.

## Actual home implementation

- Candidate route: `src/app/(candidate)/home.tsx`.
- Header: `src/features/home/DashboardHeader.tsx`.
- Stories: `src/features/home/OpportunityStories.tsx`,
  `src/features/stories/StoryViewer.tsx`, `src/app/(candidate)/add-story.tsx`.
- Feed: `src/features/feed/CommunityFeed.tsx`, `useFeedPosts.ts`,
  `FeedPostCard.tsx`.
- Discovery: real people lookup and skill catalogue exist in the expanded header.
- Existing dedicated people discovery: `src/app/(candidate)/people.tsx`.

## What existed

- Stories: real list/detail/view routes, image and video upload, a full-screen
  viewer, duplicate-safe view recording, delete by owner, close/reopen behavior,
  and feed ring state.
- Feed: real `/posts` list/create/update/delete, likes, comments, edit/delete
  comments, filters, media, comments, and optimistic likes.
- Search: debounced `/users/lookup`, `/skills/catalog`, recent people searches,
  and real result navigation.
- Notifications and profile/messaging integrations exist through separate
  existing domains.

## Defects found and corrected

- Development demo feed posts were still merged into `useFeedPosts`.
- Development demo stories were still merged into `useStoryList`.
- Home did not expose a page-level pull-to-refresh control.
- Feed error retry could fall back to the profile retry rather than retrying
  `/posts`.
- Story owner management lacked archive, viewer-list, and owner inventory
  surfaces backed by API routes.

## Backend/API gaps

Implemented with existing story tables and no migration:

- `GET /stories/mine`
- `GET /stories/{id}/viewers`
- `POST /stories/{id}/archive`
- `POST /stories/{id}/restore`

Restore policy is explicit: restoration reopens the original archived row and
creates a fresh 24-hour expiry window; it does not change `created_at`.

Still not backed by safe database additions:

- Story reactions.
- Story replies.
- Custom audiences and hidden-from-user privacy.
- Persisted archive management in a dedicated owner screen.
- Realtime reaction/reply/viewer events.

The existing story model provides public active stories only; it has no
story-level ACL fields. Adding privacy now would require a migration and a
careful privacy relationship model, not a frontend-only hide.

## UI/UX findings

- The compact header, search, stories row and feed already follow one coherent
  surface.
- Touch targets and tokens are mostly centralized.
- Demo labels and local demo content could imply a fake community. They are now
  removed from live hook composition.
- Pull-to-refresh now re-fetches profile, stories and posts.
- Story viewer now includes owner-only archive and viewer-list actions.

## Remaining risks

- PostgreSQL was unavailable, so database-backed story lifecycle tests could not
  run.
- The Alembic graph remains broken; a migration for story reactions, replies or
  privacy should wait for graph recovery.
- Full Vitest baseline remains red with 97 pre-existing failures.
- Device verification was not claimed.

