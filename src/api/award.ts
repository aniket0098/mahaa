/** Awards API — academic and professional honours with server-owned verification.
 *
 * Binds to `GET`/`POST`/`PATCH`/`DELETE /profile/awards` and
 * `POST /profile/awards/{id}/verify-request`. No route is invented.
 *
 * Verification status (`verification_status`) is never client-writable: only the
 * service can transition it, and the client must never render a verified badge
 * the server has not granted.
 */

import { apiClient } from '@/api/client';
import type { AwardCreate, AwardRead, AwardUpdate } from '@/types/profile';

export function fetchAwards(): Promise<AwardRead[]> {
  return apiClient.get<AwardRead[]>('/profile/awards');
}

export function createAward(body: AwardCreate): Promise<AwardRead> {
  return apiClient.post<AwardRead>('/profile/awards', { body });
}

export function updateAward(id: string, body: AwardUpdate): Promise<AwardRead> {
  return apiClient.patch<AwardRead>(`/profile/awards/${encodeURIComponent(id)}`, {
    body,
  });
}

export function deleteAward(id: string): Promise<void> {
  return apiClient.delete<void>(`/profile/awards/${encodeURIComponent(id)}`);
}

export function requestAwardVerification(id: string): Promise<AwardRead> {
  return apiClient.post<AwardRead>(
    `/profile/awards/${encodeURIComponent(id)}/verify-request`,
    { body: {} },
  );
}
