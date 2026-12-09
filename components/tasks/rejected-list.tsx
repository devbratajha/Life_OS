"use client";

import { Undo2 } from "lucide-react";
import { CategoryLabel } from "@/components/tasks/task-meta";
import { Button } from "@/components/ui/button";
import { useTaskActions } from "@/hooks/use-task-actions";
import { timeAgo } from "@/lib/utils/time";
import type { Task } from "@/types/db";

/** Rejected AI suggestions, kept for traceability, and restorable to the review queue. */
export function RejectedList({ tasks, now }: { tasks: Task[]; now: string }) {
  const { restore, busy } = useTaskActions();
  return (
    <ul className="divide-line border-line bg-surface divide-y rounded-xl border">
      {tasks.map((t) => (
        <li key={t.id} className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-muted truncate text-sm line-through">{t.title}</p>
            <div className="text-faint mt-1 flex items-center gap-3 text-xs">
              <CategoryLabel category={t.category} />
              {t.rejected_at && <span>Rejected {timeAgo(t.rejected_at, new Date(now))}</span>}
            </div>
          </div>
          <Button size="sm" variant="secondary" loading={busy === `restore:${t.id}`} onClick={() => restore(t)}>
            <Undo2 className="size-3.5" aria-hidden /> Restore
          </Button>
        </li>
      ))}
    </ul>
  );
}
