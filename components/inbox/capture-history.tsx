"use client";

import { FileText, ImageIcon, Mic, RotateCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { api, errorMessage } from "@/lib/api-client";
import { LIMITS } from "@/lib/constants";
import { timeAgo } from "@/lib/utils/time";
import type { CaptureWithCount } from "@/lib/services/captures";

const ICON = { text: FileText, voice: Mic, image: ImageIcon } as const;

function StatusBadge({ c }: { c: CaptureWithCount }) {
  switch (c.extraction_status) {
    case "pending":
      return <Badge>Not processed</Badge>;
    case "processing":
      return <Badge tone="accent">Processing…</Badge>;
    case "failed":
      return <Badge tone="danger">Failed</Badge>;
    case "completed":
      return c.actionable ? (
        <Badge tone="ok">
          {c.task_count} task{c.task_count === 1 ? "" : "s"}
        </Badge>
      ) : (
        <Badge>No tasks found</Badge>
      );
  }
}

export function CaptureHistory({ captures, now }: { captures: CaptureWithCount[]; now: string }) {
  const router = useRouter();
  const { show } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const nowDate = new Date(now);

  async function act(key: string, fn: () => Promise<unknown>, success: string) {
    setBusy(key);
    try {
      await fn();
      show(success);
      router.refresh();
    } catch (err) {
      show(errorMessage(err), "error");
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  if (captures.length === 0) {
    return <p className="text-faint text-[13px]">Nothing captured yet.</p>;
  }

  return (
    <ul className="divide-line border-line bg-surface divide-y rounded-xl border">
      {captures.map((c) => {
        const Icon = ICON[c.source_type];
        const stale =
          c.extraction_status === "processing" && nowDate.getTime() - new Date(c.updated_at).getTime() > LIMITS.staleProcessingMs;
        const canRetry = c.extraction_status === "failed" || c.extraction_status === "pending" || stale;
        return (
          <li key={c.id} className="flex items-start gap-3 px-4 py-3">
            <Icon className="text-faint mt-0.5 size-4 shrink-0" aria-label={c.source_type} />
            <div className="min-w-0 flex-1">
              <p className="text-fg line-clamp-2 text-sm">{c.raw_text || (c.source_type === "image" ? "Image capture" : "")}</p>
              <div className="text-faint mt-1 flex flex-wrap items-center gap-2 text-xs">
                <StatusBadge c={c} />
                <span>{timeAgo(c.created_at, nowDate)}</span>
                {c.storage_path && (
                  <a
                    href={`/api/captures/${c.id}/image`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent hover:underline"
                  >
                    View image
                  </a>
                )}
              </div>
              {c.extraction_status === "failed" && c.extraction_error && (
                <p className="text-danger mt-1 text-xs">{c.extraction_error}</p>
              )}
              {c.extraction_status === "completed" && !c.actionable && c.ai_summary && (
                <p className="text-muted mt-1 text-xs">{c.ai_summary}</p>
              )}
            </div>
            <div className="flex shrink-0 gap-1">
              {canRetry && (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busy === `retry:${c.id}`}
                  onClick={() =>
                    act(
                      `retry:${c.id}`,
                      () => api("/api/extract", { method: "POST", json: { captureId: c.id } }),
                      "Capture processed",
                    )
                  }
                >
                  {busy !== `retry:${c.id}` && <RotateCw className="size-3.5" aria-hidden />}
                  {c.extraction_status === "pending" ? "Process" : "Retry"}
                </Button>
              )}
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Delete capture"
                title="Delete capture (approved tasks are kept)"
                loading={busy === `delete:${c.id}`}
                onClick={() => act(`delete:${c.id}`, () => api(`/api/captures/${c.id}`, { method: "DELETE" }), "Capture deleted")}
              >
                {busy !== `delete:${c.id}` && <Trash2 className="size-3.5" />}
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
