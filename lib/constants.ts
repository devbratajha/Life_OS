// Domain constants shared by the UI, API validation, the AI prompt and the
// database CHECK constraints (supabase/migrations). Keep these in sync.

export const CATEGORIES = [
  "Academics",
  "Work",
  "Personal",
  "Finance",
  "Health & Fitness",
  "Shopping",
  "Social",
  "Other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const PRIORITIES = ["High", "Medium", "Low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const TASK_STATUSES = ["pending", "approved", "completed", "rejected"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const CAPTURE_SOURCES = ["text", "image", "voice"] as const;
export type CaptureSource = (typeof CAPTURE_SOURCES)[number];
export type TaskSource = CaptureSource | "manual";

export const EXTRACTION_STATUSES = ["pending", "processing", "completed", "failed"] as const;
export type ExtractionStatus = (typeof EXTRACTION_STATUSES)[number];

export const LIMITS = {
  captureTextMax: 10_000,
  titleMax: 200,
  descriptionMax: 2_000,
  /** Vercel Functions accept request bodies up to 4.5 MB; the browser compresses larger photos first. */
  imageMaxBytes: 4 * 1024 * 1024,
  tasksPerExtractionMax: 20,
  /** Same content submitted again within this window is treated as a duplicate. */
  duplicateCaptureWindowMs: 10 * 60 * 1000,
  /** AI calls allowed per user. */
  aiPerMinute: 8,
  aiPerDay: 200,
  /** A capture stuck in "processing" longer than this can be retried. */
  staleProcessingMs: 2 * 60 * 1000,
} as const;

export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"] as const;
export type ImageMimeType = (typeof IMAGE_MIME_TYPES)[number];

export const AUDIO_MIME_TYPES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav"] as const;
export type AudioMimeType = (typeof AUDIO_MIME_TYPES)[number];

export const PRIORITY_RANK: Record<Priority, number> = { High: 0, Medium: 1, Low: 2 };

export const STORAGE_BUCKET = "captures";
