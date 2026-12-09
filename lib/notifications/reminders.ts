/**
 * Reminder rules (pure). Given a user's open tasks and preferences, returns
 * the reminders that should exist right now. Each has a dedupe key so the
 * sync job can run any number of times without creating duplicates.
 */
import { dateInTz, deadlineState, diffDays, formatDeadline } from "@/lib/dates";
import type { Profile, Task } from "@/types/db";

export interface ReminderDraft {
  task_id: string;
  notification_type: "due_soon" | "due_today" | "overdue";
  title: string;
  message: string;
  dedupe_key: string;
}

export function computeReminders(
  tasks: Pick<Task, "id" | "title" | "due_date" | "due_at" | "status" | "amount" | "currency">[],
  prefs: Pick<Profile, "timezone" | "reminder_lead_days" | "notify_overdue">,
  now: Date,
): ReminderDraft[] {
  const tz = prefs.timezone;
  const today = dateInTz(now, tz);
  const out: ReminderDraft[] = [];

  for (const t of tasks) {
    if (t.status !== "approved" || !t.due_date) continue;
    const state = deadlineState(t, now, tz);
    const when = formatDeadline(t, today, tz) ?? t.due_date;

    if (state === "overdue") {
      if (!prefs.notify_overdue) continue;
      out.push({
        task_id: t.id,
        notification_type: "overdue",
        title: `Overdue: ${t.title}`,
        message: `This was due ${when.toLowerCase().startsWith("today") ? when.toLowerCase() : when}.`,
        // One overdue alert per task per deadline (re-alerts if the deadline is moved).
        dedupe_key: `overdue:${t.id}:${t.due_at ?? t.due_date}`,
      });
    } else if (state === "today") {
      out.push({
        task_id: t.id,
        notification_type: "due_today",
        title: `Due today: ${t.title}`,
        message: t.due_at ? `Due ${when.replace(/^Today, /, "at ")}.` : "Due by the end of today.",
        dedupe_key: `due_today:${t.id}:${t.due_date}`,
      });
    } else {
      const days = diffDays(today, t.due_date);
      if (prefs.reminder_lead_days > 0 && days > 0 && days <= prefs.reminder_lead_days) {
        out.push({
          task_id: t.id,
          notification_type: "due_soon",
          title: `Coming up: ${t.title}`,
          message: `Due ${when}${days === 1 ? "" : ` (in ${days} days)`}.`,
          dedupe_key: `due_soon:${t.id}:${t.due_date}`,
        });
      }
    }
  }
  return out;
}
