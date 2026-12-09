import "server-only";
import { z } from "zod";
import { ApiError } from "@/lib/api";
import { fakeAiEnabled, generateJson } from "@/lib/gemini/client";
import type { WeeklyStats } from "@/lib/tasks/insights";

const SYSTEM = `You write a short, friendly weekly review for a productivity app.
You receive JSON statistics computed from the user's real data. Use ONLY these numbers and titles. Never invent tasks, counts or trends.
Write 2-3 sentences, second person, plain and encouraging, no emojis, no headings. Mention: what was completed vs the previous week, what's still open/overdue, and the most important upcoming deadline if any.
Return {"summary": "..."}.`;

const schema = z.object({ summary: z.string().trim().min(10).max(600) });

export async function writeWeeklySummary(stats: WeeklyStats): Promise<string> {
  if (fakeAiEnabled()) {
    return `You completed ${stats.completedThisWeek} tasks this week (${stats.completedPrevWeek} the week before). ${stats.open} remain open, ${stats.overdue} overdue.`;
  }
  const { raw } = await generateJson({
    system: SYSTEM,
    user: JSON.stringify(stats),
    schema: { type: "object", properties: { summary: { type: "string" } }, required: ["summary"] },
    timeoutMs: 20_000,
  });
  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data.summary;
  } catch {}
  throw new ApiError("ai_invalid_output", "Couldn't write a summary right now. Try again.");
}
