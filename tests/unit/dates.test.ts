import { describe, expect, it } from "vitest";
import {
  addDays,
  buildDateContext,
  dateInTz,
  deadlineState,
  diffDays,
  formatDeadline,
  isISODate,
  monthGrid,
  relativeDateLabel,
  timeInTz,
  tzOffsetMinutes,
  zonedTimeToUtc,
} from "@/lib/dates";

describe("calendar arithmetic", () => {
  it("validates ISO dates including leap years", () => {
    expect(isISODate("2026-12-09")).toBe(true);
    expect(isISODate("2028-02-29")).toBe(true);
    expect(isISODate("2026-02-29")).toBe(false);
    expect(isISODate("2026-13-01")).toBe(false);
    expect(isISODate("12/09/2026")).toBe(false);
  });

  it("adds and diffs days across month and year boundaries", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(diffDays("2026-12-09", "2026-12-15")).toBe(6);
    expect(diffDays("2026-12-15", "2026-12-09")).toBe(-6);
  });
});

describe("timezones", () => {
  // 2026-12-09T20:00Z is already Dec 10 in India and still Dec 9 in New York.
  const instant = new Date("2026-12-09T20:00:00Z");

  it("computes the local calendar date per timezone", () => {
    expect(dateInTz(instant, "Asia/Kolkata")).toBe("2026-12-10");
    expect(dateInTz(instant, "America/New_York")).toBe("2026-12-09");
    expect(timeInTz(instant, "Asia/Kolkata")).toBe("01:30");
  });

  it("computes offsets including half-hour zones", () => {
    expect(tzOffsetMinutes(instant, "Asia/Kolkata")).toBe(330);
    expect(tzOffsetMinutes(instant, "America/New_York")).toBe(-300);
    expect(tzOffsetMinutes(instant, "UTC")).toBe(0);
  });

  it("converts local wall-clock time to UTC", () => {
    expect(zonedTimeToUtc("2026-12-15", "17:00", "Asia/Kolkata").toISOString()).toBe("2026-12-15T11:30:00.000Z");
    expect(zonedTimeToUtc("2026-07-01", "09:00", "America/New_York").toISOString()).toBe("2026-07-01T13:00:00.000Z");
    expect(zonedTimeToUtc("2026-12-01", "09:00", "America/New_York").toISOString()).toBe("2026-12-01T14:00:00.000Z");
  });

  it("round-trips through DST transitions", () => {
    const utc = zonedTimeToUtc("2026-03-08", "12:00", "America/New_York"); // DST starts that morning
    expect(timeInTz(utc, "America/New_York")).toBe("12:00");
    expect(dateInTz(utc, "America/New_York")).toBe("2026-03-08");
  });
});

describe("deadline classification", () => {
  const tz = "Asia/Kolkata";
  const now = new Date("2026-12-09T06:00:00Z"); // 11:30 local, Dec 9

  it("classifies date-only deadlines by local day", () => {
    expect(deadlineState({ due_date: null, due_at: null }, now, tz)).toBe("none");
    expect(deadlineState({ due_date: "2026-12-08", due_at: null }, now, tz)).toBe("overdue");
    expect(deadlineState({ due_date: "2026-12-09", due_at: null }, now, tz)).toBe("today");
    expect(deadlineState({ due_date: "2026-12-11", due_at: null }, now, tz)).toBe("soon");
    expect(deadlineState({ due_date: "2026-12-20", due_at: null }, now, tz)).toBe("later");
  });

  it("marks timed deadlines overdue once the time passes, even today", () => {
    const earlier = zonedTimeToUtc("2026-12-09", "10:00", tz).toISOString();
    const later = zonedTimeToUtc("2026-12-09", "18:00", tz).toISOString();
    expect(deadlineState({ due_date: "2026-12-09", due_at: earlier }, now, tz)).toBe("overdue");
    expect(deadlineState({ due_date: "2026-12-09", due_at: later }, now, tz)).toBe("today");
  });

  it("formats human labels", () => {
    expect(relativeDateLabel("2026-12-10", "2026-12-09")).toBe("Tomorrow");
    expect(relativeDateLabel("2026-12-11", "2026-12-09")).toBe("Friday");
    expect(relativeDateLabel("2027-01-20", "2026-12-09")).toBe("Wed, Jan 20, 2027");
    const at = zonedTimeToUtc("2026-12-09", "17:30", tz).toISOString();
    expect(formatDeadline({ due_date: "2026-12-09", due_at: at }, "2026-12-09", tz)).toBe("Today, 5:30 PM");
  });
});

describe("AI date context", () => {
  it("lists upcoming days with correct weekdays in the user's timezone", () => {
    const ctx = buildDateContext(new Date("2026-12-09T20:00:00Z"), "Asia/Kolkata", 7);
    expect(ctx.today).toBe("2026-12-10");
    expect(ctx.weekday).toBe("Thursday");
    expect(ctx.calendar[0]).toEqual({ date: "2026-12-10", weekday: "Thursday" });
    expect(ctx.calendar[1]).toEqual({ date: "2026-12-11", weekday: "Friday" });
    expect(ctx.calendar).toHaveLength(7);
  });
});

describe("monthGrid", () => {
  it("builds Monday-first weeks covering the month", () => {
    const grid = monthGrid(2026, 12);
    expect(grid[0][0]).toBe("2026-11-30"); // Dec 1 2026 is a Tuesday
    expect(grid.flat()).toContain("2026-12-31");
    expect(grid.every((w) => w.length === 7)).toBe(true);
  });
});
