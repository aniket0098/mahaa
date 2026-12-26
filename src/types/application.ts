/** Types mirroring the backend `application` domain.
 * Source of truth: `backend/app/schemas/application.py`. Keep in strict parity.
 */

/** Result of a single application submission. */
export interface ApplicationOut {
  readonly id: string;
  readonly opportunity_id: string;
  readonly status: string;
  readonly applied_at: string;
  readonly withdrawn_at: string | null;
  readonly recruiter_notes: string | null;
  readonly interview_date: string | null;
  readonly interview_feedback: string | null;
}

/** Partial data for updating an application status. */
export interface ApplicationUpdate {
  readonly status?: string;
  readonly interview_date?: string | null;
  readonly interview_feedback?: string | null;
  readonly recruiter_notes?: string | null;
}

/** Request to submit an application. */
export interface ApplicationCreate {
  readonly opportunity_id: string;
  readonly cover_letter?: string | null;
}

/** Application status lifecycle values. */
export type ApplicationStatus =
  | "submitted"
  | "under_review"
  | "shortlisted"
  | "interview"
  | "selected"
  | "rejected"
  | "withdrawn";

/** One status-change event from the audit trail. */
export interface ApplicationHistoryOut {
  readonly id: string;
  readonly application_id: string;
  readonly changed_by_id: string;
  readonly previous_status: string | null;
  readonly new_status: string;
  readonly message: string | null;
  readonly created_at: string;
}