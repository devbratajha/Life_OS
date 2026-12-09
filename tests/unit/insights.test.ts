import { describe, expect, it } from "vitest";
import { buildDashboard, buildWeeklyStats, compareByUrgency, dailySummary } from "@/lib/tasks/insights";
import type { Task } from "@/types/db";

let n = 0;
const make = (over: Partial<Task>): Task => ({
  id: `t${++n}`,
  user_id: "u",
  capture_id: null,
  extraction_index: null,
  title: "Task",
  description: null,
  due_date: null,
  due_at: null,
  deadline_ambiguous: false,
  deadline_note: null,
  category: "Other",
  priority: "Medium",
  amount: null,
  currency: null,
  confidence: null,
  status: "approved",
  source_type: "manual",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  approved_at: null,
  rejected_at: null,
  completed_at: null,
  ...over,
});

const tz = "UTC";
const now = new Date("2026-12-09T09:00:00Z");

describe("compareByUrgency", () => {
  it("orders overdue, then today, then by date, then priority", () => {
    const tasks = [
      make({ title: "later low", due_date: "2026-12-20", priority: "Low" }),
      make({ title: "none high", priority: "High" }),
      make({ title: "today low", due_date: "2026-12-09", priority: "Low" }),
      make({ title: "overdue", due_date: "2026-12-05" }),
      make({ title: "today high", due_date: "2026-12-09", priority: "High" }),
      make({ title: "today timed", due_date: "2026-12-09", due_at: "2026-12-09T15:00:00Z", priority: "Low" }),
    ];
    expect(tasks.sort(compareByUrgency(now, tz)).map((t) => t.title)).toEqual([
      "overdue",
      "today timed",
      "today high",
      "today low",
      "later low",
      "none high",
    ]);
  });
});

describe("buildDashboard", () => {
  it("computes stats and sections from real tasks", () => {
    const tasks = [
      make({ due_date: "2026-12-05" }),
      make({ due_date: "2026-12-09" }),
      make({ due_date: "2026-12-11", priority: "High" }),
      make({ due_date: "2026-12-14" }),
      make({ due_date: "2026-12-30" }),
      make({}),
    ];
    const d = buildDashboard(tasks, { pendingReview: 2, completed: 7 }, now, tz);
    expect(d.stats).toEqual({ pendingReview: 2, open: 6, dueToday: 1, overdue: 1, completed: 7, upcoming: 2 });
    expect(d.priorities).toHaveLength(3); // overdue, today, high-priority soon
    expect(d.upcoming.map((t) => t.due_date)).toEqual(["2026-12-11", "2026-12-14"]);
    expect(dailySummary(d)).toBe("You have 1 task due today, 1 overdue, 2 deadlines this week and 2 suggestions to review.");
  });

  it("summarises an empty day without inventing numbers", () => {
    const d = buildDashboard([], { pendingReview: 0, completed: 0 }, now, tz);
    expect(dailySummary(d)).toBe("Your list is clear.");
  });
});

describe("buildWeeklyStats", () => {
  it("counts completions per local day and compares with the previous week", () => {
    const done = (iso: string) => ({ completed_at: iso });
    const stats = buildWeeklyStats(
      [done("2026-12-09T08:00:00Z"), done("2026-12-09T10:00:00Z"), done("2026-12-04T10:00:00Z"), done("2026-12-01T10:00:00Z")],
      [make({ due_date: "2026-12-05" }), make({ due_date: "2026-12-12", priority: "High", title: "Exam prep" })],
      now,
      tz,
    );
    expect(stats.days).toHaveLength(7);
    expect(stats.days.at(-1)).toEqual({ date: "2026-12-09", completed: 2 });
    expect(stats.completedThisWeek).toBe(3);
    expect(stats.completedPrevWeek).toBe(1);
    expect(stats.overdue).toBe(1);
    expect(stats.importantUpcoming.map((t) => t.title)).toEqual(["Exam prep"]);
  });
});
