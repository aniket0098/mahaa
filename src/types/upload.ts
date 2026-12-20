/** Types for the chunked lecture-upload domain (`/lecture-uploads/*`). */

export interface UploadSessionCreate {
  readonly lecture_id: string;
  readonly file_size: number;
  readonly mime_type: string;
}

export interface UploadComplete {
  readonly upload_id: string;
  readonly part_count: number;
  readonly total_size: number;
}