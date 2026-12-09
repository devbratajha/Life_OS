import { describe, expect, it } from "vitest";
import { findDuplicate, titleSimilarity } from "@/lib/tasks/duplicates";

describe("duplicate detection", () => {
  const existing = [
    { id: "a", title: "Pay electricity bill", due_date: "2026-12-15" },
    { id: "b", title: "Submit ML assignment", due_date: null },
  ];

  it("ignores case, punctuation and filler words", () => {
    expect(titleSimilarity("Pay the electricity bill.", "pay electricity bill")).toBe(1);
  });

  it("matches similar titles with the same or a missing deadline", () => {
    expect(findDuplicate({ id: "x", title: "Pay my electricity bill", due_date: "2026-12-15" }, existing)?.id).toBe("a");
    expect(findDuplicate({ id: "x", title: "Submit the ML assignment", due_date: "2026-12-12" }, existing)?.id).toBe("b");
  });

  it("does not match different deadlines or different tasks", () => {
    expect(findDuplicate({ id: "x", title: "Pay electricity bill", due_date: "2027-01-15" }, existing)).toBeNull();
    expect(findDuplicate({ id: "x", title: "Pay water bill", due_date: "2026-12-15" }, existing)).toBeNull();
  });
});
