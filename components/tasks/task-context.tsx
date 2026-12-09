"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { dateInTz } from "@/lib/dates";

interface TaskContextValue {
  timezone: string;
  /** Server render time; used so server and client agree on "today". */
  now: Date;
  today: string;
}

const Ctx = createContext<TaskContextValue | null>(null);

export function TaskContextProvider({ timezone, now, children }: { timezone: string; now: string; children: ReactNode }) {
  const value = useMemo(() => {
    const d = new Date(now);
    return { timezone, now: d, today: dateInTz(d, timezone) };
  }, [timezone, now]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTaskContext() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useTaskContext must be used inside <TaskContextProvider>");
  return ctx;
}
