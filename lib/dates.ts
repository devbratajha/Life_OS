/**
 * Timezone-aware date helpers.
 *
 * Deadline convention used across LifeOS:
 *   - `due_date` (YYYY-MM-DD) is the calendar day of the deadline *in the user's
 *     timezone*. It is set for every task that has a deadline.
 *   - `due_at` (UTC instant) is set only when a specific time is known.
 *     A task with due_date but no due_at is "date-only" and is due by the end
 *     of that day.
 *
 * Plain calendar dates are manipulated as strings / UTC-midnight values so
 * that host timezone and DST never shift them.
 */

export type ISODate = string; // YYYY-MM-DD
export type HHMM = string; // 24h "HH:MM"

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isISODate(value: string): boolean {
  const m = ISO_DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function isHHMM(value: string): boolean {
  return HHMM_RE.test(value);
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

const formatterCache = new Map<string, Intl.DateTimeFormat>();
function zonedFormatter(tz: string): Intl.DateTimeFormat {
  let f = formatterCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatterCache.set(tz, f);
  }
  return f;
}

export function zonedParts(instant: Date, tz: string): ZonedParts {
  const out: Record<string, number> = {};
  for (const p of zonedFormatter(tz).formatToParts(instant)) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour === 24 ? 0 : out.hour,
    minute: out.minute,
    second: out.second,
  };
}

const pad = (n: number, len = 2) => String(n).padStart(len, "0");

/** Calendar date of `instant` as seen in `tz`. */
export function dateInTz(instant: Date, tz: string): ISODate {
  const p = zonedParts(instant, tz);
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`;
}

/** Wall-clock time of `instant` in `tz`, as HH:MM. */
export function timeInTz(instant: Date, tz: string): HHMM {
  const p = zonedParts(instant, tz);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Minutes east of UTC for `tz` at `instant` (e.g. +330 for Asia/Kolkata). */
export function tzOffsetMinutes(instant: Date, tz: string): number {
  const p = zonedParts(instant, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const truncated = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((asUtc - truncated) / 60000);
}

/** Converts a wall-clock date + time in `tz` into a UTC instant. */
export function zonedTimeToUtc(date: ISODate, time: HHMM, tz: string): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const offset1 = tzOffsetMinutes(new Date(guess), tz);
  let result = guess - offset1 * 60000;
  const offset2 = tzOffsetMinutes(new Date(result), tz);
  if (offset2 !== offset1) result = guess - offset2 * 60000;
  return new Date(result);
}

function toUtcMidnight(date: ISODate): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(date: ISODate, days: number): ISODate {
  return new Date(toUtcMidnight(date) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function diffDays(from: ISODate, to: ISODate): number {
  return Math.round((toUtcMidnight(to) - toUtcMidnight(from)) / 86_400_000);
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayIndex(date: ISODate): number {
  return new Date(toUtcMidnight(date)).getUTCDay();
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function weekdayName(date: ISODate): string {
  return WEEKDAYS[weekdayIndex(date)];
}

export function monthName(month1: number, long = true): string {
  return (long ? MONTHS_LONG : MONTHS)[month1 - 1];
}

/** "Mon, Dec 14" (+ year when it differs from `today`). */
export function formatShortDate(date: ISODate, today?: ISODate): string {
  const [y, m, d] = date.split("-").map(Number);
  const base = `${WEEKDAYS[weekdayIndex(date)].slice(0, 3)}, ${MONTHS[m - 1]} ${d}`;
  return today && today.slice(0, 4) !== String(y) ? `${base}, ${y}` : base;
}

/** "Wednesday, December 9" */
export function formatLongDate(date: ISODate): string {
  const [, m, d] = date.split("-").map(Number);
  return `${weekdayName(date)}, ${MONTHS_LONG[m - 1]} ${d}`;
}

/** Human label relative to today: Today / Tomorrow / Yesterday / weekday / short date. */
export function relativeDateLabel(date: ISODate, today: ISODate): string {
  const delta = diffDays(today, date);
  if (delta === 0) return "Today";
  if (delta === 1) return "Tomorrow";
  if (delta === -1) return "Yesterday";
  if (delta > 1 && delta < 7) return weekdayName(date);
  return formatShortDate(date, today);
}

/** "9:30 AM" from "09:30" */
export function formatTime(time: HHMM): string {
  const [h, m] = time.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${suffix}`;
}

export type DeadlineState = "none" | "overdue" | "today" | "soon" | "later";

export interface Deadline {
  due_date: string | null;
  due_at: string | null;
}

/**
 * Classifies a deadline relative to `now` in the user's timezone.
 * Date-only deadlines become overdue the day after; timed ones once the time passes.
 */
export function deadlineState(task: Deadline, now: Date, tz: string, soonDays = 3): DeadlineState {
  if (!task.due_date) return "none";
  const today = dateInTz(now, tz);
  if (task.due_at && new Date(task.due_at).getTime() < now.getTime()) return "overdue";
  const delta = diffDays(today, task.due_date);
  if (delta < 0) return "overdue";
  if (delta === 0) return "today";
  if (delta <= soonDays) return "soon";
  return "later";
}

/** Human label for a task's deadline, including time when present. */
export function formatDeadline(task: Deadline, today: ISODate, tz: string): string | null {
  if (!task.due_date) return null;
  const label = relativeDateLabel(task.due_date, today);
  if (!task.due_at) return label;
  return `${label}, ${formatTime(timeInTz(new Date(task.due_at), tz))}`;
}

export function greetingFor(hour: number): string {
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/**
 * Reference calendar handed to the AI so it never does date arithmetic itself.
 */
export function buildDateContext(now: Date, tz: string, days = 21) {
  const today = dateInTz(now, tz);
  const calendar = Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i);
    return { date, weekday: weekdayName(date) };
  });
  return { today, weekday: weekdayName(today), time: timeInTz(now, tz), timezone: tz, calendar };
}

/** Grid of dates (Monday-first weeks) covering the given month. */
export function monthGrid(year: number, month1: number): ISODate[][] {
  const first = `${pad(year, 4)}-${pad(month1)}-01`;
  const startOffset = (weekdayIndex(first) + 6) % 7; // Monday = 0
  const start = addDays(first, -startOffset);
  const daysInMonth = new Date(Date.UTC(year, month1, 0)).getUTCDate();
  const weeks = Math.ceil((startOffset + daysInMonth) / 7);
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
}
