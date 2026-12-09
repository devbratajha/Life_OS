import { AlarmClock, ArrowRight, CalendarRange, CheckCircle2, CircleDot, Inbox, ListTodo, PartyPopper, Sparkles } from "lucide-react";
import Link from "next/link";
import { StatCard } from "@/components/dashboard/stat-card";
import { CaptureComposer } from "@/components/inbox/capture-composer";
import { TaskContextProvider } from "@/components/tasks/task-context";
import { NewTaskButton, TaskList } from "@/components/tasks/task-list";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireContext } from "@/lib/auth";
import { formatLongDate, greetingFor, relativeDateLabel, zonedParts } from "@/lib/dates";
import { getProfile } from "@/lib/services/profile";
import { getDashboardTasks } from "@/lib/services/tasks";
import { buildDashboard, dailySummary } from "@/lib/tasks/insights";
import { timeAgo } from "@/lib/utils/time";
import type { Task } from "@/types/db";

export async function DashboardContent() {
  const ctx = await requireContext();
  const [profile, data] = await Promise.all([getProfile(ctx), getDashboardTasks(ctx)]);
  const now = new Date();
  const tz = profile.timezone;
  const d = buildDashboard(data.open, { pendingReview: data.pendingCount, completed: data.completedCount }, now, tz);
  const firstName = profile.full_name?.split(/\s+/)[0];

  // Group upcoming tasks by date for the "Coming up" list.
  const upcomingByDate = new Map<string, Task[]>();
  for (const t of d.upcoming) upcomingByDate.set(t.due_date!, [...(upcomingByDate.get(t.due_date!) ?? []), t]);

  return (
    <TaskContextProvider timezone={tz} now={now.toISOString()}>
      <header>
        <p className="text-[13px] text-muted">{formatLongDate(d.today)}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-fg">
          {greetingFor(zonedParts(now, tz).hour)}
          {firstName ? `, ${firstName}` : ""}
        </h1>
        <p className="mt-1.5 text-[15px] text-muted">{dailySummary(d)}</p>
      </header>

      {d.stats.pendingReview > 0 && (
        <Link
          href="/inbox"
          className="mt-6 flex items-center gap-3 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm text-fg transition-colors hover:border-accent/60"
        >
          <Sparkles className="size-4 shrink-0 text-accent" aria-hidden />
          <span className="flex-1">
            <span className="font-medium">
              {d.stats.pendingReview} AI suggestion{d.stats.pendingReview === 1 ? "" : "s"}
            </span>{" "}
            waiting for your review
          </span>
          <ArrowRight className="size-4 text-accent" aria-hidden />
        </Link>
      )}

      <section className="mt-6" aria-label="Quick capture">
        <CaptureComposer inlineResults placeholder="What's on your mind? e.g. “Buy groceries tomorrow and call my professor next Monday”" />
      </section>

      <section className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-label="Overview">
        <StatCard label="Due today" value={d.stats.dueToday} icon={AlarmClock} tone="warn" href="/tasks?sort=deadline" />
        <StatCard label="Overdue" value={d.stats.overdue} icon={CircleDot} tone="danger" href="/tasks?sort=deadline" />
        <StatCard label="Next 7 days" value={d.stats.upcoming} icon={CalendarRange} tone="accent" href="/calendar" />
        <StatCard label="Open tasks" value={d.stats.open} icon={ListTodo} href="/tasks" />
        <StatCard label="Completed" value={d.stats.completed} icon={CheckCircle2} tone="ok" href="/tasks?view=completed" className="col-span-2 sm:col-span-1" />
      </section>

      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="priorities-heading">
          <SectionHeader
            title={<span id="priorities-heading">Today&apos;s priorities</span>}
            description="Overdue first, then what's due soonest."
            action={<NewTaskButton label="Add" className="h-8 px-2.5 text-[13px]" />}
          />
          <TaskList
            tasks={d.priorities}
            empty={
              <EmptyState
                icon={PartyPopper}
                title={d.stats.open ? "Nothing urgent today" : "No tasks yet"}
                description={d.stats.open ? "Nothing is overdue or due today." : "Capture something above to get started."}
              />
            }
          />
        </section>

        <section aria-labelledby="upcoming-heading">
          <SectionHeader
            title={<span id="upcoming-heading">Coming up</span>}
            description="Due in the next 7 days."
            action={
              <Link href="/calendar" className="text-[13px] font-medium text-accent hover:underline">
                Calendar
              </Link>
            }
          />
          {upcomingByDate.size === 0 ? (
            <EmptyState icon={CalendarRange} title="A clear week ahead" description="No deadlines in the next 7 days." />
          ) : (
            <div className="space-y-4">
              {[...upcomingByDate.entries()].map(([date, tasks]) => (
                <div key={date}>
                  <h3 className="mb-1.5 text-xs font-medium tracking-wide text-faint uppercase">{relativeDateLabel(date, d.today)}</h3>
                  <TaskList tasks={tasks} compact />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="mt-10" aria-labelledby="activity-heading">
        <SectionHeader title={<span id="activity-heading">Recent activity</span>} />
        {data.recent.length === 0 ? (
          <EmptyState icon={Inbox} title="No activity yet" description="Approved and completed tasks will show up here." />
        ) : (
          <Card>
            <ul className="divide-y divide-line">
              {data.recent.map((t) => {
                const completed = t.status === "completed";
                const when = (completed ? t.completed_at : t.approved_at) ?? t.updated_at;
                return (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    {completed ? (
                      <CheckCircle2 className="size-4 shrink-0 text-ok" aria-hidden />
                    ) : (
                      <Sparkles className="size-4 shrink-0 text-accent" aria-hidden />
                    )}
                    <span className="min-w-0 flex-1 truncate text-fg">
                      <span className="text-muted">{completed ? "Completed" : t.source_type === "manual" ? "Added" : "Approved"} </span>
                      {t.title}
                    </span>
                    <time className="shrink-0 text-xs text-faint" dateTime={when}>
                      {timeAgo(when, now)}
                    </time>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </section>
    </TaskContextProvider>
  );
}
