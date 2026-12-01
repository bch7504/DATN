/** Roles allowed by the existing Java feedback intake endpoints. */
export type FeedbackReporterRole = "STUDENT" | "TEACHER";
export type FeedbackType = "GENERAL" | "BUG" | "SUGGESTION";

/** User-entered fields only; Java derives the reporter from the authenticated session. */
export interface FeedbackInput {
  type: FeedbackType;
  title: string;
  content: string;
}

/** Persisted Java report returned by intake and shown in the Admin queue. */
export interface FeedbackReport {
  id: string;
  reporterId: string;
  type: string;
  title: string;
  content: string;
  status: "OPEN" | "RESOLVED";
  resolution: string | null;
  createdAt: string;
  updatedAt: string;
}
