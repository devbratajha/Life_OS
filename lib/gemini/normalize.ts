import { addDays, diffDays, zonedTimeToUtc, type ISODate } from "@/lib/dates";
import { extractionResultSchema, type ExtractedTask } from "@/lib/validation/schemas";
import type { Category, Priority } from "@/lib/constants";

/** A validated, normalised task ready to be inserted as `pending`. */
export interface NormalizedTask {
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
  confidence: number;
}

export type ParseOutcome =
  { ok: true; actionable: boolean; summary: string; tasks: NormalizedTask[] } | { ok: false; reason: string };

const MAX_FUTURE_DAYS = 5 * 366;

/**
 * Validates raw model output (untrusted) and applies server-side sanity rules.
 * Never throws: malformed output becomes { ok: false }.
 */
export function parseExtraction(raw: unknown, ctx: { today: ISODate; timezone: string }): ParseOutcome {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(stripCodeFence(raw));
    } catch {
      return { ok: false, reason: "AI response was not valid JSON" };
    }
  }

  const parsed = extractionResultSchema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, reason: `AI response failed validation at "${issue?.path.join(".") || "root"}"` };
  }

  const seen = new Set<string>();
  const tasks: NormalizedTask[] = [];
  for (const t of parsed.data.tasks) {
    const n = normalizeTask(t, ctx);
    const key = `${n.title.toLowerCase()}|${n.due_date ?? ""}`;
    if (seen.has(key)) continue; // model repeated itself
    seen.add(key);
    tasks.push(n);
  }

  return {
    ok: true,
    actionable: tasks.length > 0,
    summary: parsed.data.summary || (tasks.length ? `Found ${tasks.length} task(s).` : "No actionable tasks found."),
    tasks,
  };
}

export function normalizeTask(t: ExtractedTask, ctx: { today: ISODate; timezone: string }): NormalizedTask {
  const dueDate = t.due_date;
  let dueTime = t.due_time;
  let ambiguous = t.deadline_ambiguous;
  const notes: string[] = [];
  if (t.ambiguity_note) notes.push(t.ambiguity_note);

  if (!dueDate) {
    dueTime = null; // a time without a date is meaningless
    if (t.deadline_text) {
      // The input mentioned a deadline the model could not resolve: ask the user.
      ambiguous = true;
      notes.push(`Couldn't work out a date from "${t.deadline_text}".`);
    }
  } else {
    const delta = diffDays(ctx.today, dueDate);
    if (delta < 0) {
      ambiguous = true;
      notes.push("This date is in the past. Please check it.");
    } else if (delta > MAX_FUTURE_DAYS) {
      ambiguous = true;
      notes.push(`This date is unusually far away (after ${addDays(ctx.today, MAX_FUTURE_DAYS).slice(0, 4)}).`);
    }
  }

  const description = t.description && t.description.toLowerCase() !== t.title.toLowerCase() ? t.description : null;

  return {
    title: t.title.replace(/[.\s]+$/, ""),
    description,
    due_date: dueDate,
    due_at: dueDate && dueTime ? zonedTimeToUtc(dueDate, dueTime, ctx.timezone).toISOString() : null,
    deadline_ambiguous: ambiguous,
    deadline_note: notes.length ? notes.join(" ").slice(0, 300) : null,
    category: t.category,
    priority: t.priority,
    amount: t.amount === null ? null : Math.round(t.amount * 100) / 100,
    currency: t.amount === null ? null : t.currency,
    confidence: Math.round(t.confidence * 100) / 100,
  };
}

function stripCodeFence(s: string): string {
  return s
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
}
