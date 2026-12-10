import { z } from "zod";
import { CATEGORIES, LIMITS, PRIORITIES } from "@/lib/constants";
import { isHHMM, isISODate, isValidTimeZone } from "@/lib/dates";

const trimmed = (max: number) => z.string().trim().max(max);

export const isoDate = z.string().refine(isISODate, "Use a valid date (YYYY-MM-DD)");
export const hhmm = z.string().refine(isHHMM, "Use a valid 24-hour time (HH:MM)");
export const categorySchema = z.enum(CATEGORIES);
export const prioritySchema = z.enum(PRIORITIES);
export const timezoneSchema = z.string().refine(isValidTimeZone, "Unknown timezone");
export const uuidSchema = z.uuid();

const amountSchema = z.number().nonnegative().max(1e12).finite();
const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Use a 3-letter currency code");

// ---------------------------------------------------------------------------
// API input
// ---------------------------------------------------------------------------

/** JSON body for POST /api/captures (text and voice transcripts). */
export const textCaptureSchema = z.object({
  text: trimmed(LIMITS.captureTextMax).min(1, "Enter something to capture"),
  source: z.enum(["text", "voice"]).default("text"),
  extract: z.boolean().default(true),
});

export const extractRequestSchema = z.object({ captureId: uuidSchema });

/** Fields a user can set on a task (create + edit). */
const taskFields = {
  title: trimmed(LIMITS.titleMax).min(1, "Title is required"),
  description: trimmed(LIMITS.descriptionMax).nullable(),
  due_date: isoDate.nullable(),
  due_time: hhmm.nullable(),
  category: categorySchema,
  priority: prioritySchema,
  amount: amountSchema.nullable(),
  currency: currencySchema.nullable(),
};

export const createTaskSchema = z
  .object({
    ...taskFields,
    description: taskFields.description.default(null),
    due_date: taskFields.due_date.default(null),
    due_time: taskFields.due_time.default(null),
    category: taskFields.category.default("Other"),
    priority: taskFields.priority.default("Medium"),
    amount: taskFields.amount.default(null),
    currency: taskFields.currency.default(null),
  })
  .refine((t) => !t.due_time || t.due_date, { message: "A time needs a date", path: ["due_time"] });

export const updateTaskSchema = z
  .object({
    ...taskFields,
    /** Completing / reopening. Approve and reject have their own endpoints. */
    status: z.enum(["approved", "completed"]),
  })
  .partial()
  .refine((t) => Object.keys(t).length > 0, "Nothing to update")
  .refine((t) => !(t.due_time && t.due_date === null), { message: "A time needs a date", path: ["due_time"] });

export const bulkIdsSchema = z.object({ ids: z.array(uuidSchema).min(1).max(100) });

export const TASK_SORTS = ["deadline", "priority", "created"] as const;
export const TASK_VIEWS = ["active", "completed", "pending", "rejected", "all"] as const;

export const taskQuerySchema = z.object({
  view: z.enum(TASK_VIEWS).default("active"),
  category: categorySchema.optional(),
  priority: prioritySchema.optional(),
  q: trimmed(200).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  sort: z.enum(TASK_SORTS).default("deadline"),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});
export type TaskQuery = z.infer<typeof taskQuerySchema>;

export const profileUpdateSchema = z
  .object({
    full_name: trimmed(120).nullable(),
    timezone: timezoneSchema,
    reminder_lead_days: z.number().int().min(0).max(14),
    notify_overdue: z.boolean(),
  })
  .partial()
  .refine((p) => Object.keys(p).length > 0, "Nothing to update");

// ---------------------------------------------------------------------------
// AI output. Treated as untrusted: everything is checked before it is stored.
// ---------------------------------------------------------------------------

export const extractedTaskSchema = z.object({
  title: trimmed(LIMITS.titleMax).min(1),
  description: trimmed(LIMITS.descriptionMax).nullable(),
  due_date: isoDate.nullable(),
  due_time: hhmm.nullable(),
  deadline_text: trimmed(200).nullable(),
  deadline_ambiguous: z.boolean(),
  ambiguity_note: trimmed(300).nullable(),
  category: categorySchema,
  priority: prioritySchema,
  amount: amountSchema.nullable(),
  currency: currencySchema.nullable(),
  confidence: z.number().min(0).max(1),
});

// `actionable` is re-derived from the task list after validation, so a model
// that says actionable=true with no tasks cannot create an empty result.
export const extractionResultSchema = z.object({
  actionable: z.boolean(),
  summary: trimmed(500),
  tasks: z.array(extractedTaskSchema).max(LIMITS.tasksPerExtractionMax),
});

export type ExtractedTask = z.infer<typeof extractedTaskSchema>;
export type ExtractionResult = z.infer<typeof extractionResultSchema>;

export const searchSchema = z.object({
  q: trimmed(200).default(""),
  status: z.enum(["open", "completed", "all"]).default("all"),
  category: categorySchema.optional(),
  priority: prioritySchema.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});
export type SearchInput = z.infer<typeof searchSchema>;
