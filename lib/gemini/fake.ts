/**
 * TEST-ONLY deterministic stand-in for Gemini, enabled with LIFEOS_FAKE_AI=1.
 * It lets automated end-to-end tests exercise the full capture -> review ->
 * approve pipeline without network calls or API costs. It is NOT the product's
 * extraction logic and is disabled on production deployments.
 *
 * Behaviour: "simulate ai outage" throws like a Gemini outage; input containing
 * "nothing to do" or "weather is" is non-actionable; otherwise the
 * text is split on ",", ";" and " and " into tasks, and "today"/"tomorrow"
 * map to dates from the provided calendar.
 */
import { ApiError } from "@/lib/api";
import type { ExtractionInput } from "@/lib/gemini/client";

export function fakeExtraction(input: ExtractionInput) {
  const text = (input.text ?? "").trim();
  if (/simulate ai outage/i.test(text)) {
    throw new ApiError("ai_unavailable", "The AI service is temporarily unavailable. Your capture was saved. Retry shortly.");
  }
  if (!text || /nothing to do|weather is/i.test(text)) {
    return { actionable: false, summary: "No actionable tasks in this text.", tasks: [] };
  }
  const { today, calendar } = input.dateContext;
  const tomorrow = calendar[1]?.date ?? today;
  const segments = text
    .split(/,|;|\band\b/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const tasks = segments.map((segment) => {
    const due_date = /tomorrow/i.test(segment) ? tomorrow : /today/i.test(segment) ? today : null;
    const title = segment
      .replace(/\b(by |on )?(today|tomorrow)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    return {
      title: (title.charAt(0).toUpperCase() + title.slice(1)).slice(0, 200) || "Untitled task",
      description: null,
      due_date,
      due_time: null,
      deadline_text: due_date ? (/tomorrow/i.test(segment) ? "tomorrow" : "today") : null,
      deadline_ambiguous: false,
      ambiguity_note: null,
      category: /pay|bill|rent/i.test(segment) ? "Finance" : /assignment|exam|submit/i.test(segment) ? "Academics" : "Personal",
      priority: /urgent|important/i.test(segment) ? "High" : "Medium",
      amount: null,
      currency: null,
      confidence: 0.9,
    };
  });
  return { actionable: true, summary: `Found ${tasks.length} task(s).`, tasks };
}
