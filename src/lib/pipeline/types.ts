/**
 * Shared types for the content pipeline.
 */

export interface StepLog {
  step: string;
  status: "ok" | "error" | "skip";
  message?: string;
  ts: string;
}
