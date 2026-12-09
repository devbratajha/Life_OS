"use client";

import { Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, errorMessage } from "@/lib/api-client";
import { relativeDateLabel, weekdayName } from "@/lib/dates";
import { cn } from "@/lib/utils/cn";
import type { WeeklyStats } from "@/lib/tasks/insights";

export function WeeklyReview({ stats, today }: { stats: WeeklyStats; today: string }) {
  const [summary, setSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const max = Math.max(1, ...stats.days.map((d) => d.completed));
  const delta = stats.completedThisWeek - stats.completedPrevWeek;

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      setSummary((await api<{ summary: string }>("/api/summary", { method: "POST" })).summary);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="p-4">
      <div className="flex items-baseline justify-between">
        <p className="text-fg text-2xl font-semibold tabular-nums">
          {stats.completedThisWeek}
          <span className="text-muted ml-1.5 text-[13px] font-normal">completed in the last 7 days</span>
        </p>
        {stats.completedPrevWeek > 0 || stats.completedThisWeek > 0 ? (
          <span className={cn("text-xs font-medium", delta >= 0 ? "text-ok" : "text-muted")}>
            {delta >= 0 ? "+" : ""}
            {delta} vs last week
          </span>
        ) : null}
      </div>

      <div
        className="mt-4 flex h-20 items-end gap-2"
        role="img"
        aria-label={`Completed per day: ${stats.days.map((d) => `${weekdayName(d.date)} ${d.completed}`).join(", ")}`}
      >
        {stats.days.map((d) => (
          <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
            <div className="flex w-full flex-1 items-end">
              <div
                className={cn(
                  "w-full rounded-sm",
                  d.completed ? "bg-accent" : "bg-subtle",
                  d.date === today && d.completed && "bg-accent-hover",
                )}
                style={{ height: `${Math.max(6, (d.completed / max) * 100)}%` }}
                title={`${d.completed} completed`}
              />
            </div>
            <span className={cn("text-[10px]", d.date === today ? "text-fg font-semibold" : "text-faint")}>
              {weekdayName(d.date).slice(0, 2)}
            </span>
          </div>
        ))}
      </div>

      <dl className="border-line mt-4 grid grid-cols-2 gap-3 border-t pt-3 text-[13px]">
        <div>
          <dt className="text-muted">Still open</dt>
          <dd className="text-fg font-medium">{stats.open}</dd>
        </div>
        <div>
          <dt className="text-muted">Overdue</dt>
          <dd className={cn("font-medium", stats.overdue ? "text-danger" : "text-fg")}>{stats.overdue}</dd>
        </div>
      </dl>

      {stats.importantUpcoming.length > 0 && (
        <div className="border-line mt-3 border-t pt-3">
          <p className="text-muted text-xs">Important this week</p>
          <ul className="mt-1 space-y-0.5 text-[13px]">
            {stats.importantUpcoming.map((t) => (
              <li key={t.id} className="flex justify-between gap-2">
                <span className="text-fg truncate">{t.title}</span>
                <span className="text-faint shrink-0">{relativeDateLabel(t.due_date!, today)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="border-line mt-4 border-t pt-3">
        {summary ? (
          <div>
            <p className="text-fg text-[13px] leading-relaxed">{summary}</p>
            <p className="text-faint mt-1 flex items-center gap-1 text-[11px]">
              <Sparkles className="size-3" aria-hidden /> Written by AI from the numbers above
            </p>
          </div>
        ) : (
          <Button size="sm" variant="ghost" onClick={generate} loading={loading} className="-ml-2">
            {!loading && <Sparkles className="text-accent size-3.5" aria-hidden />}
            Summarise my week
          </Button>
        )}
        {error && <p className="text-danger mt-1 text-[13px]">{error}</p>}
      </div>
    </Card>
  );
}
