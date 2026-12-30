/** Portfolio and external links API.
 *
 * Binds to the `ProfileLink` domain via the aggregate (`GET /profile` returns
 * `links`) and dedicated CRUD endpoints. No route is invented: the client reads
 * links from the aggregate and writes them through the same section-style
 * contract used by education/experience/projects.
 *
 * Each link is one external/professional URL per (user, kind) pair — a GitHub
 * profile, a LinkedIn URL, an ORCID, a ResearchGate page, a personal website,
 * or any other professional link.
 */

import { apiClient } from '@/api/client';
import type { LinkCreate, LinkRead, LinkUpdate } from '@/types/profile';

export function fetchLinks(): Promise<LinkRead[]> {
  return apiClient.get<LinkRead[]>('/profile/links');
}

export function createLink(body: LinkCreate): Promise<LinkRead> {
  return apiClient.post<LinkRead>('/profile/links', { body });
}

export function updateLink(id: string, body: LinkUpdate): Promise<LinkRead> {
  return apiClient.patch<LinkRead>(`/profile/links/${encodeURIComponent(id)}`, {
    body,
  });
}

export function deleteLink(id: string): Promise<void> {
  return apiClient.delete<void>(`/profile/links/${encodeURIComponent(id)}`);
}
