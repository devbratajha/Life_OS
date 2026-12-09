import type {
  CaptureSource,
  Category,
  ExtractionStatus,
  Priority,
  TaskSource,
  TaskStatus,
} from "@/lib/constants";

export interface Profile {
  id: string;
  full_name: string | null;
  timezone: string;
  reminder_lead_days: number;
  notify_overdue: boolean;
  created_at: string;
  updated_at: string;
}

export interface Capture {
  id: string;
  user_id: string;
  source_type: CaptureSource;
  raw_text: string | null;
  storage_path: string | null;
  mime_type: string | null;
  content_hash: string;
  extraction_status: ExtractionStatus;
  extraction_error: string | null;
  actionable: boolean | null;
  ai_summary: string | null;
  ai_model: string | null;
  prompt_version: string | null;
  attempts: number;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  capture_id: string | null;
  extraction_index: number | null;
  title: string;
  description: string | null;
  due_date: string | null;
  due_at: string | null;
  deadline_ambiguous: boolean;
  deadline_note: string | null;
  category: Category;
  priority: Priority;
  amount: number | null;
  currency: string | null;
  confidence: number | null;
  status: TaskStatus;
  source_type: TaskSource;
  created_at: string;
  updated_at: string;
  approved_at: string | null;
  rejected_at: string | null;
  completed_at: string | null;
}

export interface Notification {
  id: string;
  user_id: string;
  task_id: string | null;
  title: string;
  message: string;
  notification_type: "due_soon" | "due_today" | "overdue" | "summary" | "system";
  is_read: boolean;
  scheduled_at: string;
  dedupe_key: string | null;
  created_at: string;
}

/** A pending task together with the capture it came from (for the review queue). */
export interface PendingTask extends Task {
  capture: Pick<Capture, "id" | "source_type" | "raw_text" | "storage_path" | "created_at"> | null;
}
