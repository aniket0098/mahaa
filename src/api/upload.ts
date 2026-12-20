/**
 * Chunked upload API for self-hosted lecture videos (up to 1 GB).
 *
 * Drives `POST /lecture-uploads`, `PUT /lecture-uploads/{id}/parts/{n}`,
 * `POST .../complete`, `GET .../{id}` and `DELETE .../{id}`.
 *
 * The file is read in chunks via `expo-file-system` and each chunk is sent as a
 * raw body, so a 1 GB video never occupies more than one chunk in RAM.
 */

import { env } from '@/lib/env';
import { apiClient } from '@/api/client';
import type { UploadSessionCreate, UploadComplete } from '@/types/upload';

export interface UploadSession {
  readonly upload_id: string;
  readonly chunk_size: number;
  readonly max_bytes: number;
  readonly expires_at: string;
}

export interface UploadStatus {
  readonly upload_id: string;
  readonly status: string;
  readonly total_size: number | null;
  readonly received_parts: readonly number[];
  readonly lecture_id: string | null;
  readonly error: string | null;
}

export async function createUploadSession(
  form: UploadSessionCreate,
): Promise<UploadSession> {
  return apiClient.post<UploadSession>('/lecture-uploads', { body: form });
}

export async function uploadPart(
  uploadId: string,
  partNumber: number,
  chunk: Blob | ArrayBuffer,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const url = `${env.apiBaseUrl}/lecture-uploads/${uploadId}/parts/${partNumber}`;
  // Use XHR so we get upload progress; fetch cannot report upload progress.
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total) {
        onProgress?.(event.loaded / event.total);
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Upload part ${partNumber} failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error('Network error uploading part'));
    xhr.onabort = () => reject(new Error('Upload cancelled'));
    xhr.send(chunk);
  });
}

export async function completeUpload(
  uploadId: string,
  form: UploadComplete,
): Promise<{ lecture_id: string; processing_status: string; status: string }> {
  return apiClient.post(`/lecture-uploads/${uploadId}/complete`, { body: form });
}

export async function getUploadStatus(uploadId: string): Promise<UploadStatus> {
  return apiClient.get<UploadStatus>(`/lecture-uploads/${uploadId}`);
}

export async function cancelUpload(uploadId: string): Promise<void> {
  await apiClient.delete(`/lecture-uploads/${uploadId}`);
}
