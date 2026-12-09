"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CATEGORY_COLOR } from "@/components/tasks/task-meta";
import { useTaskContext } from "@/components/tasks/task-context";
import { TaskList } from "@/components/tasks/task-list";
import { EmptyState } from "@/components/ui/empty-state";
import { formatLongDate, monthName } from "@/lib/dates";
import { cn } from "@/lib/utils/cn";
import type { Task } from "@/types/db";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function CalendarView({
  year,
  month,
  weeks,
  tasks,
  prev,
  next,
}: {
  year: number;
  month: number;
  weeks: string[][];
  tasks: Task[];
  prev: string;
  next: string;
}) {
  const { today } = useTaskContext();
  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;
  const [selected, setSelected] = useState(today.startsWith(monthPrefix) ? today : `${monthPrefix}-01`);

  const byDate = new Map<string, Task[]>();
  for (const t of tasks) byDate.set(t.due_date!, [...(byDate.get(t.due_date!) ?? []), t]);
  const selectedTasks = byDate.get(selected) ?? [];

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-fg">
          {monthName(month)} {year}
        </h2>
        <div className="flex items-center gap-1">
          <Link href={`/calendar?month=${prev}`} className="rounded-lg p-2 text-muted hover:bg-subtle hover:text-fg" aria-label="Previous month">
            <ChevronLeft className="size-4" />
          </Link>
          <Link href="/calendar" className="rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-muted hover:bg-subtle hover:text-fg">
            Today
          </Link>
          <Link href={`/calendar?month=${next}`} className="rounded-lg p-2 text-muted hover:bg-subtle hover:text-fg" aria-label="Next month">
            <ChevronRight className="size-4" />
          </Link>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="grid grid-cols-7 border-b border-line bg-canvas">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-2 text-center text-xs font-medium text-faint">
              {d}
            </div>
          ))}
        </div>
        <div role="grid" aria-label={`${monthName(month)} ${year}`}>
          {weeks.map((week) => (
            <div key={week[0]} role="row" className="grid grid-cols-7 border-b border-line last:border-b-0">
              {week.map((date) => {
                const inMonth = date.startsWith(monthPrefix);
                const dayTasks = byDate.get(date) ?? [];
                const open = dayTasks.filter((t) => t.status !== "completed");
                const overdue = date < today && open.length > 0;
                return (
                  <button
                    key={date}
                    role="gridcell"
                    type="button"
                    onClick={() => setSelected(date)}
                    aria-selected={selected === date}
                    aria-label={`${formatLongDate(date)}, ${dayTasks.length} task${dayTasks.length === 1 ? "" : "s"}`}
                    className={cn(
                      "flex min-h-14 flex-col items-stretch border-r border-line p-1.5 text-left transition-colors last:border-r-0 sm:min-h-24",
                      !inMonth && "bg-canvas/60",
                      selected === date ? "bg-accent-soft/60" : "hover:bg-subtle/60",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-6 items-center justify-center self-start rounded-full text-xs",
                        date === today ? "bg-accent font-semibold text-accent-fg" : inMonth ? "text-fg" : "text-faint",
                      )}
                    >
                      {Number(date.slice(8))}
                    </span>
                    {/* Desktop: titles. Mobile: dots. */}
                    <span className="mt-1 hidden space-y-0.5 sm:block">
                      {dayTasks.slice(0, 3).map((t) => (
                        <span
                          key={t.id}
                          className={cn(
                            "flex items-center gap-1 truncate rounded px-1 text-[11px] leading-4",
                            t.status === "completed" ? "text-faint line-through" : overdue ? "text-danger" : "text-fg",
                          )}
                        >
                          <span className="size-1.5 shrink-0 rounded-full" style={{ background: CATEGORY_COLOR[t.category] }} />
                          <span className="truncate">{t.title}</span>
                        </span>
                      ))}
                      {dayTasks.length > 3 && <span className="px-1 text-[11px] text-faint">+{dayTasks.length - 3} more</span>}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-0.5 sm:hidden">
                      {dayTasks.slice(0, 4).map((t) => (
                        <span key={t.id} className="size-1.5 rounded-full" style={{ background: t.status === "completed" ? "var(--line-strong)" : CATEGORY_COLOR[t.category] }} />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <section className="mt-6" aria-live="polite">
        <h3 className="mb-2 text-sm font-semibold text-fg">{formatLongDate(selected)}</h3>
        <TaskList
          tasks={selectedTasks}
          empty={<EmptyState icon={CalendarDays} title="Nothing due" description="No tasks have a deadline on this day." />}
        />
      </section>
    </div>
  );
}
