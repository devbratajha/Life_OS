import { ChevronLeft, ChevronRight, ListChecks, SearchX } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { RejectedList } from "@/components/tasks/rejected-list";
import { TaskContextProvider } from "@/components/tasks/task-context";
import { TaskFilters } from "@/components/tasks/task-filters";
import { NewTaskButton, TaskList } from "@/components/tasks/task-list";
import { EmptyState } from "@/components/ui/empty-state";
import { requireContext } from "@/lib/auth";
import { deadlineState, type DeadlineState } from "@/lib/dates";
import { getProfile } from "@/lib/services/profile";
import { listTasks } from "@/lib/services/tasks";
import { taskQuerySchema } from "@/lib/validation/schemas";
import type { Task } from "@/types/db";

const PAGE_SIZE = 50;
const GROUP_LABEL: Record<DeadlineState, string> = {
  overdue: "Overdue",
  today: "Today",
  soon: "Next few days",
  later: "Later",
  none: "No deadline",
};

export async function TasksContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const flat = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const parsed = taskQuerySchema.safeParse({ ...flat, limit: PAGE_SIZE });
  const query = parsed.success ? parsed.data : taskQuerySchema.parse({ limit: PAGE_SIZE });

  const ctx = await requireContext();
  const [profile, { tasks, total }] = await Promise.all([getProfile(ctx), listTasks(ctx, query)]);
  const now = new Date();
  const tz = profile.timezone;
  const filtered = Boolean(query.category || query.priority || query.q);

  // Group active tasks by urgency when sorted by deadline.
  const grouped = query.view === "active" && query.sort === "deadline";
  const groups = new Map<DeadlineState, Task[]>();
  if (grouped) {
    for (const t of tasks) {
      const s = deadlineState(t, now, tz);
      groups.set(s, [...(groups.get(s) ?? []), t]);
    }
  }
  const order: DeadlineState[] = ["overdue", "today", "soon", "later", "none"];

  const pageLink = (offset: number) => {
    const p = new URLSearchParams(flat as Record<string, string>);
    if (offset) p.set("offset", String(offset));
    else p.delete("offset");
    return `/tasks?${p.toString()}`;
  };

  return (
    <TaskContextProvider timezone={tz} now={now.toISOString()}>
      <PageHeader title="My Tasks" description="Everything you've approved or added." action={<NewTaskButton />} />
      <TaskFilters
        values={{ view: query.view, category: query.category, priority: query.priority, sort: query.sort, q: query.q }}
      />

      <div className="mt-6">
        {tasks.length === 0 ? (
          filtered ? (
            <EmptyState icon={SearchX} title="No matching tasks" description="Try a different search or clear the filters." />
          ) : (
            <EmptyState
              icon={ListChecks}
              title={
                query.view === "completed"
                  ? "Nothing completed yet"
                  : query.view === "rejected"
                    ? "No rejected suggestions"
                    : "No tasks here"
              }
              description={query.view === "active" ? "Capture something or add a task manually." : undefined}
            />
          )
        ) : query.view === "rejected" ? (
          <RejectedList tasks={tasks} now={now.toISOString()} />
        ) : grouped ? (
          <div className="space-y-6">
            {order
              .filter((s) => groups.has(s))
              .map((s) => (
                <section key={s} aria-label={GROUP_LABEL[s]}>
                  <h2
                    className={`mb-2 text-xs font-medium tracking-wide uppercase ${s === "overdue" ? "text-danger" : "text-faint"}`}
                  >
                    {GROUP_LABEL[s]} <span className="text-faint">· {groups.get(s)!.length}</span>
                  </h2>
                  <TaskList tasks={groups.get(s)!} />
                </section>
              ))}
          </div>
        ) : (
          <TaskList tasks={tasks} />
        )}

        {total > PAGE_SIZE && (
          <nav className="text-muted mt-6 flex items-center justify-between text-[13px]" aria-label="Pagination">
            <span>
              {query.offset + 1}–{Math.min(query.offset + PAGE_SIZE, total)} of {total}
            </span>
            <div className="flex gap-2">
              {query.offset > 0 && (
                <Link
                  href={pageLink(Math.max(0, query.offset - PAGE_SIZE))}
                  className="hover:text-fg inline-flex items-center gap-1"
                >
                  <ChevronLeft className="size-4" /> Previous
                </Link>
              )}
              {query.offset + PAGE_SIZE < total && (
                <Link href={pageLink(query.offset + PAGE_SIZE)} className="hover:text-fg inline-flex items-center gap-1">
                  Next <ChevronRight className="size-4" />
                </Link>
              )}
            </div>
          </nav>
        )}
      </div>
    </TaskContextProvider>
  );
}
