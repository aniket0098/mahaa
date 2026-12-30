/** Languages API — language proficiency management.
 *
 * Binds to `GET`/`POST`/`PATCH`/`DELETE /profile/languages`. No route is invented.
 *
 * One row per (user, language) pair — a language can be claimed once, and a
 * duplicate is a 409, not a silent success.
 */

import { apiClient } from '@/api/client';
import type { LanguageCreate, LanguageRead, LanguageUpdate } from '@/types/profile';

export function fetchLanguages(): Promise<LanguageRead[]> {
  return apiClient.get<LanguageRead[]>('/profile/languages');
}

export function createLanguage(body: LanguageCreate): Promise<LanguageRead> {
  return apiClient.post<LanguageRead>('/profile/languages', { body });
}

export function updateLanguage(
  id: string,
  body: LanguageUpdate,
): Promise<LanguageRead> {
  return apiClient.patch<LanguageRead>(
    `/profile/languages/${encodeURIComponent(id)}`,
    { body },
  );
}

export function deleteLanguage(id: string): Promise<void> {
  return apiClient.delete<void>(`/profile/languages/${encodeURIComponent(id)}`);
}
