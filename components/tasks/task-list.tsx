"use client";

import { Check, FileText, ImageIcon, Mic, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { DeadlineLabel, CategoryLabel, formatAmount, PriorityLabel } from "@/components/tasks/task-meta";
import { useTaskContext } from "@/components/tasks/task-context";
import { TaskForm } from "@/components/tasks/task-form";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useTaskActions } from "@/hooks/use-task-actions";
import { cn } from "@/lib/utils/cn";
import type { Task } from "@/types/db";

const SOURCE_ICON = { text: FileText, voice: Mic, image: ImageIcon, manual: null } as const;

export function TaskRow({ task, onOpen, compact = false }: { task: Task; onOpen: (t: Task) => void; compact?: boolean }) {
  const { now, timezone, today } = useTaskContext();
  const { setCompleted, busy } = useTaskActions();
  // Scope optimistic state to the status it started from so Undo / server refreshes always win.
  const [optimistic, setOptimistic] = useState<{ from: Task["status"]; completed: boolean } | null>(null);
  const completed = optimistic && optimistic.from === task.status ? optimistic.completed : task.status === "completed";
  const SourceIcon = SOURCE_ICON[task.source_type];

  async function toggle() {
    const next = !completed;
    setOptimistic({ from: task.status, completed: next });
    const result = await setCompleted(task, next);
    if (!result) setOptimistic(null); // revert on failure
  }

  return (
    <li className="group hover:bg-subtle/60 flex items-start gap-3 px-3 py-2.5 transition-colors sm:px-4">
      <button
        type="button"
        role="checkbox"
        aria-checked={completed}
        aria-label={completed ? `Reopen ${task.title}` : `Complete ${task.title}`}
        onClick={toggle}
        disabled={busy === `status:${task.id}`}
        className={cn(
          "mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border transition-colors",
          completed ? "border-accent bg-accent text-accent-fg" : "border-line-strong hover:border-accent",
          task.priority === "High" && !completed && "border-danger/70",
        )}
      >
        {completed && <Check className="size-3" strokeWidth={3} />}
      </button>

      <button type="button" onClick={() => onOpen(task)} className="min-w-0 flex-1 text-left">
        <p className={cn("text-fg text-sm leading-5", completed && "text-faint line-through")}>{task.title}</p>
        {!compact && task.description && <p className="text-muted mt-0.5 line-clamp-1 text-[13px]">{task.description}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <DeadlineLabel task={task} now={now} timezone={timezone} today={today} completed={completed} />
          <CategoryLabel category={task.category} />
          <PriorityLabel priority={task.priority} />
          {task.amount != null && <span className="text-muted text-xs">{formatAmount(task.amount, task.currency)}</span>}
          {SourceIcon && <SourceIcon className="text-faint size-3" aria-label={`Captured from ${task.source_type}`} />}
        </div>
      </button>
    </li>
  );
}

/** List of tasks with a shared editor modal. */
export function TaskList({
  tasks,
  compact,
  empty,
  className,
}: {
  tasks: Task[];
  compact?: boolean;
  empty?: ReactNode;
  className?: string;
}) {
  const [editing, setEditing] = useState<Task | null>(null);
  if (tasks.length === 0) return <>{empty ?? null}</>;
  return (
    <>
      <ul className={cn("divide-line border-line bg-surface divide-y overflow-hidden rounded-xl border", className)}>
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} onOpen={setEditing} compact={compact} />
        ))}
      </ul>
      <TaskEditorModal task={editing} onClose={() => setEditing(null)} />
    </>
  );
}

export function TaskEditorModal({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const { timezone } = useTaskContext();
  const { update, remove, busy } = useTaskActions();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const close = () => {
    setConfirmDelete(false);
    onClose();
  };

  return (
    <Modal open={!!task} onClose={close} title="Edit task">
      {task && !confirmDelete && (
        <TaskForm
          key={task.id}
          task={task}
          timezone={timezone}
          submitLabel="Save"
          busy={busy === `update:${task.id}`}
          onCancel={close}
          onDelete={() => setConfirmDelete(true)}
          onSubmit={async (payload) => {
            if (await update(task, payload)) close();
          }}
        />
      )}
      {task && confirmDelete && (
        <div>
          <p className="text-muted text-sm">
            Delete <span className="text-fg font-medium">“{task.title}”</span>? This can&apos;t be undone.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              loading={busy === `delete:${task.id}`}
              onClick={async () => {
                if (await remove(task)) close();
              }}
            >
              Delete task
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function NewTaskButton({ label = "New task", className }: { label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const { timezone } = useTaskContext();
  const { create, busy } = useTaskActions();
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} className={className}>
        <Plus className="size-4" aria-hidden />
        {label}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New task"
        description="Added straight to your list, no AI involved."
      >
        <TaskForm
          timezone={timezone}
          submitLabel="Add task"
          busy={busy === "create"}
          onCancel={() => setOpen(false)}
          onSubmit={async (payload) => {
            if (await create(payload)) setOpen(false);
          }}
        />
      </Modal>
    </>
  );
}
