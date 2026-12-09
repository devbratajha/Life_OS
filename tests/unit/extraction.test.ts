import { describe, expect, it } from "vitest";
import { parseExtraction } from "@/lib/gemini/normalize";

const ctx = { today: "2026-12-09", timezone: "Asia/Kolkata" };

const task = (over: Record<string, unknown> = {}) => ({
  title: "Submit CS assignment",
  description: "Complete and submit the CS assignment.",
  due_date: "2026-12-12",
  due_time: null,
  deadline_text: "by December 12",
  deadline_ambiguous: false,
  ambiguity_note: null,
  category: "Academics",
  priority: "High",
  amount: null,
  currency: null,
  confidence: 0.98,
  ...over,
});

describe("parseExtraction", () => {
  it("accepts a valid single-task response", () => {
    const r = parseExtraction({ actionable: true, summary: "Found 1 task.", tasks: [task()] }, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.actionable).toBe(true);
    expect(r.tasks[0]).toMatchObject({
      title: "Submit CS assignment",
      due_date: "2026-12-12",
      due_at: null,
      category: "Academics",
    });
  });

  it("accepts JSON strings, including fenced code blocks", () => {
    const raw = "```json\n" + JSON.stringify({ actionable: true, summary: "", tasks: [task()] }) + "\n```";
    expect(parseExtraction(raw, ctx).ok).toBe(true);
  });

  it("handles non-actionable input", () => {
    const r = parseExtraction({ actionable: false, summary: "Just a remark about the weather.", tasks: [] }, ctx);
    expect(r).toMatchObject({ ok: true, actionable: false, tasks: [] });
  });

  it("derives actionable from tasks, ignoring a contradictory flag", () => {
    const r = parseExtraction({ actionable: true, summary: "x", tasks: [] }, ctx);
    expect(r).toMatchObject({ ok: true, actionable: false });
  });

  it("converts a timed deadline to UTC using the user's timezone", () => {
    const r = parseExtraction(
      { actionable: true, summary: "", tasks: [task({ due_date: "2026-12-15", due_time: "17:00" })] },
      ctx,
    );
    expect(r.ok && r.tasks[0].due_at).toBe("2026-12-15T11:30:00.000Z");
  });

  it("keeps bill amounts and currency", () => {
    const r = parseExtraction(
      {
        actionable: true,
        summary: "",
        tasks: [task({ title: "Pay electricity bill", category: "Finance", amount: 1450, currency: "inr" })],
      },
      ctx,
    );
    expect(r.ok && r.tasks[0]).toMatchObject({ amount: 1450, currency: "INR", category: "Finance" });
  });

  it("flags past dates and unresolved deadline phrases for review", () => {
    const r = parseExtraction(
      {
        actionable: true,
        summary: "",
        tasks: [
          task({ due_date: "2026-12-01" }),
          task({ title: "Call Rahul", due_date: null, deadline_text: "sometime soonish" }),
        ],
      },
      ctx,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.tasks[0].deadline_ambiguous).toBe(true);
    expect(r.tasks[0].deadline_note).toMatch(/past/);
    expect(r.tasks[1].deadline_ambiguous).toBe(true);
    expect(r.tasks[1].due_date).toBeNull();
  });

  it("drops a time that has no date and never invents a deadline", () => {
    const r = parseExtraction(
      { actionable: true, summary: "", tasks: [task({ due_date: null, due_time: "10:00", deadline_text: null })] },
      ctx,
    );
    expect(r.ok && r.tasks[0]).toMatchObject({ due_date: null, due_at: null, deadline_ambiguous: false });
  });

  it("removes duplicated tasks in one response", () => {
    const r = parseExtraction({ actionable: true, summary: "", tasks: [task(), task({ title: "submit cs assignment." })] }, ctx);
    expect(r.ok && r.tasks).toHaveLength(1);
  });

  it.each([
    ["not JSON", "I found some tasks for you!"],
    ["missing tasks", { actionable: true, summary: "" }],
    ["unknown category", { actionable: true, summary: "", tasks: [task({ category: "Errands" })] }],
    ["bad date", { actionable: true, summary: "", tasks: [task({ due_date: "12/12/2026" })] }],
    ["confidence out of range", { actionable: true, summary: "", tasks: [task({ confidence: 4 })] }],
    ["negative amount", { actionable: true, summary: "", tasks: [task({ amount: -5 })] }],
    ["empty title", { actionable: true, summary: "", tasks: [task({ title: "  " })] }],
  ])("rejects malformed output: %s", (_label, raw) => {
    expect(parseExtraction(raw, ctx).ok).toBe(false);
  });
});
