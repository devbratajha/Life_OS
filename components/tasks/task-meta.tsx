import { AlertTriangle, CalendarClock, Flag } from "lucide-react";
import type { Category, Priority } from "@/lib/constants";
import { deadlineState, formatDeadline, type Deadline } from "@/lib/dates";
import { cn } from "@/lib/utils/cn";

export const CATEGORY_COLOR: Record<Category, string> = {
  Academics: "#5b7fd6",
  Work: "#7a68c9",
  Personal: "#3f9a8a",
  Finance: "#c08a2b",
  "Health & Fitness": "#d0645a",
  Shopping: "#c060a0",
  Social: "#3c94c4",
  Other: "#8f8f87",
};

export function CategoryLabel({ category, className }: { category: Category; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted", className)}>
      <span aria-hidden className="size-2 rounded-full" style={{ background: CATEGORY_COLOR[category] }} />
      {category}
    </span>
  );
}

export function PriorityLabel({ priority, showMedium = false }: { priority: Priority; showMedium?: boolean }) {
  if (priority === "Medium" && !showMedium) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs",
        priority === "High" ? "font-medium text-danger" : priority === "Low" ? "text-faint" : "text-muted",
      )}
    >
      <Flag className="size-3" aria-hidden fill={priority === "High" ? "currentColor" : "none"} />
      {priority}
      <span className="sr-only"> priority</span>
    </span>
  );
}

export function DeadlineLabel({
  task,
  now,
  timezone,
  today,
  completed = false,
}: {
  task: Deadline & { deadline_ambiguous?: boolean };
  now: Date;
  timezone: string;
  today: string;
  completed?: boolean;
}) {
  const label = formatDeadline(task, today, timezone);
  if (!label) return null;
  const state = completed ? "later" : deadlineState(task, now, timezone);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs",
        state === "overdue" && "font-medium text-danger",
        state === "today" && "font-medium text-warn",
        (state === "soon" || state === "later") && "text-muted",
      )}
    >
      {task.deadline_ambiguous ? (
        <AlertTriangle className="size-3 text-warn" aria-label="Date needs confirmation" />
      ) : (
        <CalendarClock className="size-3" aria-hidden />
      )}
      {state === "overdue" ? `Overdue · ${label}` : label}
    </span>
  );
}

export function formatAmount(amount: number, currency: string | null) {
  if (!currency) return amount.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}
