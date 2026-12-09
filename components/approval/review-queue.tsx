"use client";

import { CheckCheck, FileText, ImageIcon, Inbox, Mic } from "lucide-react";
import { useMemo } from "react";
import { ReviewCard, type ReviewTask } from "@/components/approval/review-card";
import { useTaskContext } from "@/components/tasks/task-context";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useTaskActions } from "@/hooks/use-task-actions";
import { timeAgo } from "@/lib/utils/time";
import type { PendingTask } from "@/types/db";

type Item = PendingTask & ReviewTask;

const SOURCE = {
  text: { icon: FileText, label: "Typed note" },
  voice: { icon: Mic, label: "Voice note" },
  image: { icon: ImageIcon, label: "Image" },
} as const;

/** Pending suggestions grouped by the capture they came from. */
export function ReviewQueue({ items }: { items: Item[] }) {
  const { now } = useTaskContext();
  const { approveMany, busy } = useTaskActions();

  const groups = useMemo(() => {
    const map = new Map<string, { capture: Item["capture"]; tasks: Item[] }>();
    for (const t of items) {
      const key = t.capture_id ?? t.id;
      if (!map.has(key)) map.set(key, { capture: t.capture, tasks: [] });
      map.get(key)!.tasks.push(t);
    }
    return [...map.entries()];
  }, [items]);

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title="Nothing to review"
        description="Capture a note, screenshot or voice memo above. Tasks the AI finds will wait here for your approval."
      />
    );
  }

  return (
    <div className="space-y-6">
      {items.length > 1 && (
        <div className="flex justify-end">
          <Button variant="secondary" size="sm" loading={busy === "bulk"} onClick={() => approveMany(items.map((i) => i.id))}>
            <CheckCheck className="size-3.5" aria-hidden />
            Approve all ({items.length})
          </Button>
        </div>
      )}
      {groups.map(([key, group]) => {
        const source = group.capture ? SOURCE[group.capture.source_type] : null;
        const Icon = source?.icon ?? FileText;
        return (
          <section key={key} aria-label="Suggestions from one capture">
            {group.capture && (
              <div className="mb-2.5 flex gap-3">
                {group.capture.storage_path ? (
                  <a href={`/api/captures/${group.capture.id}/image`} target="_blank" rel="noreferrer" className="shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private signed-URL redirect, not optimisable */}
                    <img
                      src={`/api/captures/${group.capture.id}/image`}
                      alt="Captured image"
                      className="size-14 rounded-lg border border-line object-cover"
                    />
                  </a>
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-xs text-faint">
                    <Icon className="size-3.5" aria-hidden />
                    {source?.label} · {timeAgo(group.capture.created_at, now)}
                    {group.tasks.length > 1 && <> · {group.tasks.length} suggestions</>}
                  </p>
                  {group.capture.raw_text && (
                    <p className="mt-1 line-clamp-2 text-[13px] text-muted italic">“{group.capture.raw_text}”</p>
                  )}
                </div>
                {group.tasks.length > 1 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="self-start"
                    loading={busy === "bulk"}
                    onClick={() => approveMany(group.tasks.map((t) => t.id))}
                  >
                    Approve these
                  </Button>
                )}
              </div>
            )}
            <div className="grid gap-3 lg:grid-cols-2">
              {group.tasks.map((t) => (
                <ReviewCard key={t.id} task={t} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
