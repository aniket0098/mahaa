// src/api/applications.ts — API integration for job applications.
// All calls go through the single HTTP client in src/api/, never fetch directly.

import { apiClient } from '@/api/client';
import type {
  ApplicationHistoryOut,
  ApplicationOut,
  ApplicationUpdate,
} from '@/types/application';
import type { FastApiPage } from '@/types/story';

export interface ApplicationFilterParams {
  status?: string;
  page?: number;
  pageSize?: number;
  opportunity_id?: string;
}

export async function submitApplication(
  opportunityId: string,
  coverLetter?: string | null,
): Promise<ApplicationOut> {
  return apiClient.post<ApplicationOut>('/applications', {
    body: { opportunity_id: opportunityId, cover_letter: coverLetter },
  });
}

export async function fetchApplications(
  params?: ApplicationFilterParams,
): Promise<FastApiPage<ApplicationOut>> {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.page) query.set('page', String(params.page));
  if (params?.pageSize) query.set('page_size', String(params.pageSize));

  const queryString = query.toString();
  const path = queryString ? `/applications?${queryString}` : '/applications';

  return apiClient.get<FastApiPage<ApplicationOut>>(path);
}

export async function fetchApplication(
  applicationId: string,
): Promise<ApplicationOut> {
  return apiClient.get<ApplicationOut>(`/applications/${applicationId}`);
}

export async function fetchEmployerApplications(
  params?: ApplicationFilterParams & { company_id?: string },
): Promise<ApplicationOut[]> {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.company_id) query.set('company_id', params.company_id);
  if (params?.opportunity_id) query.set('opportunity_id', params.opportunity_id);

  const queryString = query.toString();
  const path = queryString ? `/applications/employer?${queryString}` : '/applications/employer';

  return apiClient.get<ApplicationOut[]>(path);
}

export async function withdrawApplication(
  applicationId: string,
): Promise<ApplicationOut> {
  return apiClient.patch<ApplicationOut>(`/applications/${applicationId}/withdraw`, {
    body: {},
  });
}

export async function updateApplicationStatus(
  applicationId: string,
  data: ApplicationUpdate,
): Promise<ApplicationOut> {
  return apiClient.patch<ApplicationOut>(`/applications/${applicationId}`, {
    body: data,
  });
}

export async function fetchApplicationHistory(
  applicationId: string,
): Promise<ApplicationHistoryOut[]> {
  return apiClient.get<ApplicationHistoryOut[]>(
    `/applications/${applicationId}/history`,
  );
}

export interface InterviewOut {
  id: string;
  application_id: string;
  scheduled_by_id: string;
  scheduled_at: string;
  ends_at: string | null;
  interview_type: string | null;
  location: string | null;
  employer_instructions: string | null;
  status: string;
  candidate_confirmed: boolean;
  created_at: string;
  updated_at: string;
}

export interface InterviewCreate {
  scheduled_at: string;
  ends_at?: string | null;
  interview_type?: string | null;
  location?: string | null;
  employer_instructions?: string | null;
}

export async function fetchApplicationInterviews(
  applicationId: string,
): Promise<InterviewOut[]> {
  return apiClient.get<InterviewOut[]>(
    `/applications/${applicationId}/interviews`.replace(
      '{application_id}',
      applicationId,
    ),
  );
}

export async function scheduleInterview(
  applicationId: string,
  data: InterviewCreate,
): Promise<InterviewOut> {
  return apiClient.post<InterviewOut>(
    `/applications/${applicationId}/interviews`.replace(
      '{application_id}',
      applicationId,
    ),
    { body: data },
  );
}

export async function confirmInterview(
  interviewId: string,
  confirmed: boolean,
): Promise<InterviewOut> {
  return apiClient.patch<InterviewOut>(
    `/interviews/${interviewId}/confirm`.replace('{interviewId}', interviewId),
    { body: { confirmed } },
  );
}