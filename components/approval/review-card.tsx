"use client";

import { AlertTriangle, Check, Copy, Pencil, X } from "lucide-react";
import { useState } from "react";
import { CategoryLabel, DeadlineLabel, formatAmount, PriorityLabel } from "@/components/tasks/task-meta";
import { useTaskContext } from "@/components/tasks/task-context";
import { TaskForm } from "@/components/tasks/task-form";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useTaskActions } from "@/hooks/use-task-actions";
import { cn } from "@/lib/utils/cn";
import type { Task } from "@/types/db";

export type ReviewTask = Task & { duplicateOf?: { id: string; title: string } | null };

export function ConfidenceIndicator({ value }: { value: number | null }) {
  if (value == null) return null;
  const level = value >= 0.85 ? 3 : value >= 0.6 ? 2 : 1;
  const label = ["", "Low", "Medium", "High"][level];
  return (
    <span className="text-muted inline-flex items-center gap-1.5 text-xs" title={`AI confidence ${Math.round(value * 100)}%`}>
      <span className="flex items-end gap-0.5" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn(
              "w-1 rounded-sm",
              i === 1 ? "h-1.5" : i === 2 ? "h-2.5" : "h-3.5",
              i <= level ? (level === 1 ? "bg-warn" : "bg-accent") : "bg-line-strong",
            )}
          />
        ))}
      </span>
      {label} confidence
    </span>
  );
}

export function ReviewCard({
  task,
  onResolved,
}: {
  task: ReviewTask;
  onResolved?: (id: string, outcome: "approved" | "rejected") => void;
}) {
  const { now, timezone, today } = useTaskContext();
  const { approve, reject, busy } = useTaskActions();
  const [editing, setEditing] = useState(false);
  const [resolved, setResolved] = useState<"approved" | "rejected" | null>(null);

  const finish = (outcome: "approved" | "rejected") => {
    setResolved(outcome);
    onResolved?.(task.id, outcome);
  };

  if (resolved) {
    return (
      <div className="border-line bg-surface text-muted flex items-center gap-2 rounded-xl border px-4 py-3 text-sm">
        {resolved === "approved" ? <Check className="text-ok size-4" /> : <X className="size-4" />}
        <span className="truncate">
          {resolved === "approved" ? "Added" : "Dismissed"} “{task.title}”
        </span>
      </div>
    );
  }

  return (
    <article className="border-line bg-surface rounded-xl border p-4" aria-label={`Suggested task: ${task.title}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-fg text-[15px] leading-snug font-medium">{task.title}</h3>
        <ConfidenceIndicator value={task.confidence} />
      </div>
      {task.description && <p className="text-muted mt-1 text-[13px]">{task.description}</p>}

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {task.due_date ? (
          <DeadlineLabel task={task} now={now} timezone={timezone} today={today} />
        ) : (
          <span className="text-faint text-xs">No deadline</span>
        )}
        <CategoryLabel category={task.category} />
        <PriorityLabel priority={task.priority} showMedium />
        {task.amount != null && <span className="text-fg text-xs font-medium">{formatAmount(task.amount, task.currency)}</span>}
      </div>

      {task.deadline_ambiguous && (
        <p className="bg-warn-soft text-warn mt-3 flex gap-2 rounded-lg px-3 py-2 text-[13px]">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{task.deadline_note ?? "Please confirm the date."} Use Edit to fix it.</span>
        </p>
      )}
      {task.duplicateOf && (
        <p className="bg-subtle text-muted mt-3 flex gap-2 rounded-lg px-3 py-2 text-[13px]">
          <Copy className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            Looks like <span className="text-fg font-medium">“{task.duplicateOf.title}”</span>, already in your tasks.
          </span>
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          size="sm"
          loading={busy === `approve:${task.id}`}
          onClick={async () => {
            if (await approve(task)) finish("approved");
          }}
        >
          <Check className="size-3.5" aria-hidden />
          Approve
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
          <Pencil className="size-3.5" aria-hidden />
          Edit
        </Button>
        <Button
          size="sm"
          variant="ghost"
          loading={busy === `reject:${task.id}`}
          onClick={async () => {
            if (await reject(task)) finish("rejected");
          }}
        >
          <X className="size-3.5" aria-hidden />
          Reject
        </Button>
      </div>

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title="Review suggestion"
        description="Fix anything the AI got wrong, then approve."
      >
        <TaskForm
          task={task}
          timezone={timezone}
          submitLabel="Save & approve"
          busy={busy === `approve:${task.id}`}
          onCancel={() => setEditing(false)}
          onSubmit={async (payload) => {
            if (await approve(task, payload)) {
              setEditing(false);
              finish("approved");
            }
          }}
        />
      </Modal>
    </article>
  );
}
