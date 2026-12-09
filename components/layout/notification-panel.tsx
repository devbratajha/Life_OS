"use client";

import { AlarmClock, Bell, CalendarClock, CircleAlert, Info } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils/cn";
import { timeAgo } from "@/lib/utils/time";
import type { Notification } from "@/types/db";

const ICON = {
  overdue: { icon: CircleAlert, className: "text-danger" },
  due_today: { icon: AlarmClock, className: "text-warn" },
  due_soon: { icon: CalendarClock, className: "text-accent" },
  summary: { icon: Info, className: "text-muted" },
  system: { icon: Info, className: "text-muted" },
} as const;

export function NotificationPanel({
  notifications,
  unread,
  now,
}: {
  notifications: Notification[];
  unread: number;
  now: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const isUnread = (n: Notification) => !n.is_read && !readIds.has(n.id);
  const unreadCount = Math.max(0, unread - notifications.filter((n) => !n.is_read && readIds.has(n.id)).length);

  async function markRead(ids: string[] | "all") {
    const local = ids === "all" ? notifications.map((n) => n.id) : ids;
    setReadIds((s) => new Set([...s, ...local]));
    try {
      await api("/api/notifications", { method: "PATCH", json: { ids } });
      router.refresh();
    } catch {
      setReadIds((s) => new Set([...s].filter((id) => !local.includes(id))));
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
        className="text-muted hover:bg-subtle hover:text-fg relative rounded-lg p-2"
      >
        <Bell className="size-[18px]" />
        {unreadCount > 0 && (
          <span className="bg-danger absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-4 font-semibold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="border-line bg-surface absolute top-full right-0 z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border shadow-xl md:right-auto md:left-0"
        >
          <div className="border-line flex items-center justify-between border-b px-4 py-2.5">
            <h2 className="text-sm font-semibold">Notifications</h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markRead("all")}
                className="text-accent text-[13px] font-medium hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="text-muted px-4 py-8 text-center text-[13px]">
              No reminders yet. You&apos;ll be notified about upcoming, due and overdue tasks.
            </p>
          ) : (
            <ul className="divide-line max-h-96 divide-y overflow-y-auto">
              {notifications.map((n) => {
                const meta = ICON[n.notification_type];
                return (
                  <li key={n.id}>
                    <Link
                      href="/tasks"
                      onClick={() => {
                        if (isUnread(n)) void markRead([n.id]);
                        setOpen(false);
                      }}
                      className={cn("hover:bg-subtle/60 flex gap-3 px-4 py-3", isUnread(n) && "bg-accent-soft/30")}
                    >
                      <meta.icon className={cn("mt-0.5 size-4 shrink-0", meta.className)} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className={cn("text-fg block text-[13px]", isUnread(n) && "font-medium")}>{n.title}</span>
                        <span className="text-muted block text-xs">{n.message}</span>
                        <span className="text-faint mt-0.5 block text-[11px]">{timeAgo(n.scheduled_at, new Date(now))}</span>
                      </span>
                      {isUnread(n) && <span className="bg-accent mt-1.5 size-2 shrink-0 rounded-full" aria-label="Unread" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
