/** Cover image API — upload, replace, and remove the account's cover/banner.
 *
 * Binds to `GET`/`PUT`/`DELETE /profile/cover`. No route is invented.
 *
 * A cover image is a media asset the account already owns (uploaded via
 * `POST /media`), and this module only stores/clears the pointer. The bytes
 * themselves follow the existing media contract: raw-body upload with real
 * progress, authenticated reads, ownership enforced server-side.
 */

import { apiClient } from '@/api/client';
import {
  uploadPickedMedia,
  type PickedMedia,
  type UploadProgress,
} from '@/api/media';
import type { CoverImageRead, CoverImageUpdate } from '@/types/profile';

/** `GET /profile/cover` — the stored cover, or an empty read model when none. */
export function fetchCoverImage(): Promise<CoverImageRead> {
  return apiClient.get<CoverImageRead>('/profile/cover');
}

/**
 * `PUT /profile/cover` — point the account at an asset it already owns.
 *
 * The caller uploads through `uploadPickedMedia` (or any media upload) and then
 * sends the returned `media_id` here. `media_id: null` clears the pointer, so
 * upload and clear are both served by this route.
 */
export function setCoverImage(body: CoverImageUpdate): Promise<CoverImageRead> {
  return apiClient.put<CoverImageRead>('/profile/cover', { body });
}

/** `DELETE /profile/cover` — clear the pointer, keep the asset. */
export function removeCoverImage(): Promise<void> {
  return apiClient.delete<void>('/profile/cover');
}

/**
 * Upload a cover image and point the account at it in one step.
 *
 * Returns the cover read model so the caller can render it immediately. The
 * upload reports real byte progress via `expo-file-system` (native) or XHR
 * (web), matching the existing photo/document contract.
 */
export async function uploadCoverImage(
  picked: PickedMedia,
  onProgress?: (progress: UploadProgress) => void,
): Promise<CoverImageRead> {
  const media = await uploadPickedMedia(picked, onProgress);
  return setCoverImage({ media_id: media.id ?? null });
}
