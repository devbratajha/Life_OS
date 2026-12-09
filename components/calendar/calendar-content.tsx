import { CalendarView } from "@/components/calendar/calendar-view";
import { TaskContextProvider } from "@/components/tasks/task-context";
import { requireContext } from "@/lib/auth";
import { dateInTz, monthGrid } from "@/lib/dates";
import { getProfile } from "@/lib/services/profile";
import { getTasksInRange } from "@/lib/services/tasks";

const fmt = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

export async function CalendarContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { month: monthParam } = await searchParams;
  const ctx = await requireContext();
  const profile = await getProfile(ctx);
  const now = new Date();
  const today = dateInTz(now, profile.timezone);

  const match = typeof monthParam === "string" ? /^(\d{4})-(\d{2})$/.exec(monthParam) : null;
  let year = Number(today.slice(0, 4));
  let month = Number(today.slice(5, 7));
  if (match && Number(match[2]) >= 1 && Number(match[2]) <= 12) {
    year = Number(match[1]);
    month = Number(match[2]);
  }

  const weeks = monthGrid(year, month);
  const tasks = await getTasksInRange(ctx, weeks[0][0], weeks.at(-1)!.at(-1)!);
  const prev = month === 1 ? fmt(year - 1, 12) : fmt(year, month - 1);
  const next = month === 12 ? fmt(year + 1, 1) : fmt(year, month + 1);

  return (
    <TaskContextProvider timezone={profile.timezone} now={now.toISOString()}>
      <CalendarView key={fmt(year, month)} year={year} month={month} weeks={weeks} tasks={tasks} prev={prev} next={next} />
    </TaskContextProvider>
  );
}
