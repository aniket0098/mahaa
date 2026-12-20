/**
 * Lectures API — the unified catalogue of MAHAJOB-hosted and external lectures.
 *
 * Backed by `GET /api/v1/lectures` (list/search/filter) and
 * `GET /api/v1/lectures/{id}` (detail).
 *
 * No `fetch` here — `apiClient` is the only transport.
 */

import { apiClient } from '@/api/client';
import {
  loadPlayableVideoUri as loadPlayableVideoUriFromMedia,
} from '@/api/media';
import type { CourseDetail } from '@/types/course';
import type { Lecture } from '@/types/lecture';
import type { FastApiPage } from '@/types/story';

export interface LectureListParams {
  q?: string;
  category?: string;
  topic?: string;
  course_id?: string;
  instructor_id?: string;
  source_type?: 'self_hosted' | 'youtube' | 'external_embed';
  status?: 'draft' | 'published';
  page?: number;
  page_size?: number;
}

export async function fetchLectures(
  params?: LectureListParams,
): Promise<FastApiPage<Lecture>> {
  const query = new URLSearchParams();
  if (params?.q) query.set('q', params.q);
  if (params?.category) query.set('category', params.category);
  if (params?.topic) query.set('topic', params.topic);
  if (params?.course_id) query.set('course_id', params.course_id);
  if (params?.instructor_id) query.set('instructor_id', params.instructor_id);
  if (params?.source_type) query.set('source_type', params.source_type);
  if (params?.status) query.set('status', params.status);
  if (params?.page) query.set('page', String(params.page));
  if (params?.page_size) query.set('page_size', String(params.page_size));

  const queryString = query.toString();
  const path = queryString ? `/lectures?${queryString}` : '/lectures';
  return apiClient.get<FastApiPage<Lecture>>(path);
}

export async function fetchLecture(lectureId: string): Promise<Lecture> {
  return apiClient.get<Lecture>(`/lectures/${lectureId}`);
}

/**
 * `GET /courses/{id}` — a lecture always belongs to a course, so the lecture
 * module shares the course-detail fetch on the same transport.
 */
export async function fetchCourse(courseId: string): Promise<CourseDetail> {
  return apiClient.get<CourseDetail>(`/courses/${courseId}`);
}

export async function fetchLectureStreamToken(mediaId: string): Promise<string> {
  const result = await apiClient.post<{ token: string }>(
    `/lecture-media/${mediaId}/token`,
  );
  return result.token;
}

/**
 * Download authenticated media bytes and return a local file URI for the
 * player. Delegates to the shared implementation in `@/api/media` so the
 * bearer token is attached on every platform.
 */
export async function loadPlayableVideoUri(
  servedAt: string,
): Promise<string> {
  return loadPlayableVideoUriFromMedia(servedAt);
}

/** Resolve a playable video URI for a lecture — downloads the media first. */
export async function resolveLectureVideoUri(
  servedAt: string,
): Promise<string> {
  return loadPlayableVideoUri(servedAt);
}

