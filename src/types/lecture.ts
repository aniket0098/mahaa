/** Types mirroring the backend `lectures` domain (src/api/lectures.ts). */

export type LectureSourceType = 'self_hosted' | 'youtube' | 'external_embed';
export type LectureProcessingStatus =
  | 'pending_upload'
  | 'uploading'
  | 'uploaded'
  | 'validating'
  | 'processing'
  | 'generating_thumbnail'
  | 'ready'
  | 'failed'
  | 'cancelled';

export interface LectureInstructor {
  readonly id: string;
  readonly name: string;
  readonly public_id: string;
}

export interface Lecture {
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly course_id: string | null;
  readonly category: string | null;
  readonly skill_level: 'beginner' | 'intermediate' | 'advanced' | 'expert' | null;
  readonly language: string | null;
  readonly difficulty: string | null;
  readonly tags: readonly string[] | null;
  readonly duration_seconds: number | null;
  readonly is_preview: boolean;
  readonly status: 'draft' | 'published';
  readonly processing_status: LectureProcessingStatus | null;
  readonly source_type: LectureSourceType | null;
  readonly provider: string | null;
  readonly provider_video_id: string | null;
  readonly external_url: string | null;
  readonly media_id: string | null;
  readonly thumbnail_media_id: string | null;
  readonly course_title: string | null;
  readonly instructor: LectureInstructor | null;
  readonly kind: 'hosted_video' | 'external_video' | 'reading' | null;
}
