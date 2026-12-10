"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import type { TaskPayload } from "@/components/tasks/task-form";
import { api, errorMessage } from "@/lib/api-client";
import type { Task } from "@/types/db";

/**
 * All task mutations go through the API (never directly to the database),
 * then the server-rendered page is refreshed so every widget stays in sync.
 */
export function useTaskActions() {
  const router = useRouter();
  const { show } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const refresh = useCallback(() => startTransition(() => router.refresh()), [router]);

  const run = useCallback(
    async <T>(key: string, fn: () => Promise<T>, success?: string, undo?: () => void): Promise<T | null> => {
      setBusy(key);
      try {
        const result = await fn();
        if (success) show(success, "success", undo ? { label: "Undo", onClick: undo } : undefined);
        refresh();
        return result;
      } catch (err) {
        show(errorMessage(err), "error");
        return null;
      } finally {
        setBusy(null);
      }
    },
    [refresh, show],
  );

  const setCompleted = useCallback(
    (task: Task, completed: boolean): Promise<Task | null> =>
      run(
        `status:${task.id}`,
        () => api<Task>(`/api/tasks/${task.id}`, { method: "PATCH", json: { status: completed ? "completed" : "approved" } }),
        completed ? `Completed “${task.title}”` : `Reopened “${task.title}”`,
        completed
          ? () => void api(`/api/tasks/${task.id}`, { method: "PATCH", json: { status: "approved" } }).then(refresh)
          : undefined,
      ),
    [run, refresh],
  );

  return {
    busy,
    refresh,
    setCompleted,
    create: (payload: TaskPayload) =>
      run("create", () => api<Task>("/api/tasks", { method: "POST", json: payload }), "Task added"),
    update: (task: Task, payload: Partial<TaskPayload>) =>
      run(`update:${task.id}`, () => api<Task>(`/api/tasks/${task.id}`, { method: "PATCH", json: payload }), "Changes saved"),
    remove: (task: Task) =>
      run(`delete:${task.id}`, () => api(`/api/tasks/${task.id}`, { method: "DELETE" }), `Deleted “${task.title}”`),
    approve: (task: Task, edits?: Partial<TaskPayload>) =>
      run(
        `approve:${task.id}`,
        () => api<{ task: Task }>(`/api/tasks/${task.id}/approve`, { method: "POST", json: edits ?? {} }),
        `Added “${edits?.title ?? task.title}” to your tasks`,
      ),
    reject: (task: Task) =>
      run(
        `reject:${task.id}`,
        () => api(`/api/tasks/${task.id}/reject`, { method: "POST" }),
        "Suggestion dismissed",
        () => void api(`/api/tasks/${task.id}/restore`, { method: "POST" }).then(refresh),
      ),
    restore: (task: Task) =>
      run(`restore:${task.id}`, () => api(`/api/tasks/${task.id}/restore`, { method: "POST" }), "Moved back to review"),
    approveMany: async (ids: string[]) => {
      const result = await run("bulk", () =>
        api<{ approved: number; results: { ok: boolean }[] }>("/api/tasks/bulk-approve", { method: "POST", json: { ids } }),
      );
      if (result) {
        const failed = ids.length - result.approved;
        show(
          failed
            ? `Approved ${result.approved}; ${failed} couldn't be approved (refresh to see why).`
            : `Approved ${result.approved} suggestion${result.approved === 1 ? "" : "s"}`,
          failed ? "error" : "success",
        );
      }
      return result;
    },
  };
}
