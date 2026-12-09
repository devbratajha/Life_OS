/**
 * Pure task logic used by the dashboard, task list and reminders.
 * No I/O, so it's unit-tested directly.
 */
import { PRIORITY_RANK } from "@/lib/constants";
import { addDays, dateInTz, deadlineState, diffDays, type DeadlineState } from "@/lib/dates";
import type { Task } from "@/types/db";

const STATE_RANK: Record<DeadlineState, number> = { overdue: 0, today: 1, soon: 2, later: 3, none: 4 };

type Sortable = Pick<Task, "due_date" | "due_at" | "priority" | "created_at">;

/** Overdue first, then nearest deadline, then priority. */
export function compareByUrgency(now: Date, tz: string) {
  return (a: Sortable, b: Sortable) => {
    const sa = STATE_RANK[deadlineState(a, now, tz)];
    const sb = STATE_RANK[deadlineState(b, now, tz)];
    if (sa !== sb) return sa - sb;
    if (a.due_date && b.due_date && a.due_date !== b.due_date) return a.due_date < b.due_date ? -1 : 1;
    // Same day: timed deadlines come before "by end of day".
    if (a.due_at !== b.due_at) {
      if (!a.due_at) return 1;
      if (!b.due_at) return -1;
      return a.due_at < b.due_at ? -1 : 1;
    }
    const pr = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (pr !== 0) return pr;
    return a.created_at < b.created_at ? -1 : 1;
  };
}

export function compareByPriority(now: Date, tz: string) {
  const urgency = compareByUrgency(now, tz);
  return (a: Sortable, b: Sortable) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || urgency(a, b);
}

export interface DashboardData {
  today: string;
  stats: {
    pendingReview: number;
    open: number;
    dueToday: number;
    overdue: number;
    completed: number;
    upcoming: number;
  };
  /** What needs attention today: overdue, due today, then high priority due soon. */
  priorities: Task[];
  /** Due in the next `upcomingDays` days (after today). */
  upcoming: Task[];
}

export function buildDashboard(
  openTasks: Task[],
  counts: { pendingReview: number; completed: number },
  now: Date,
  tz: string,
  upcomingDays = 7,
): DashboardData {
  const today = dateInTz(now, tz);
  const horizon = addDays(today, upcomingDays);
  const sorted = [...openTasks].sort(compareByUrgency(now, tz));

  let overdue = 0;
  let dueToday = 0;
  const priorities: Task[] = [];
  const upcoming: Task[] = [];

  for (const t of sorted) {
    const state = deadlineState(t, now, tz);
    if (state === "overdue") overdue++;
    if (state === "today") dueToday++;

    if (state === "overdue" || state === "today") priorities.push(t);
    else if (state === "soon" && t.priority === "High") priorities.push(t);

    if (t.due_date && t.due_date > today && t.due_date <= horizon) upcoming.push(t);
  }

  // When nothing is urgent, surface the most important undated work instead of an empty list.
  if (priorities.length === 0) {
    priorities.push(...sorted.filter((t) => !t.due_date && t.priority === "High").slice(0, 3));
  }

  return {
    today,
    stats: {
      pendingReview: counts.pendingReview,
      open: openTasks.length,
      dueToday,
      overdue,
      completed: counts.completed,
      upcoming: upcoming.length,
    },
    priorities: priorities.slice(0, 8),
    upcoming: upcoming.slice(0, 10),
  };
}

/** Plain-language daily summary built only from real counts (no AI involved). */
export function dailySummary(d: DashboardData): string {
  const parts: string[] = [];
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (d.stats.dueToday) parts.push(`${plural(d.stats.dueToday, "task")} due today`);
  if (d.stats.overdue) parts.push(`${d.stats.overdue} overdue`);
  if (d.stats.upcoming) parts.push(`${plural(d.stats.upcoming, "deadline")} this week`);
  if (d.stats.pendingReview) parts.push(`${plural(d.stats.pendingReview, "suggestion")} to review`);
  if (parts.length === 0) {
    return d.stats.open ? `Nothing due today. ${plural(d.stats.open, "open task")} on your list.` : "Your list is clear.";
  }
  const last = parts.pop();
  return `You have ${parts.length ? `${parts.join(", ")} and ${last}` : last}.`;
}

export function daysUntil(task: Pick<Task, "due_date">, today: string): number | null {
  return task.due_date ? diffDays(today, task.due_date) : null;
}
