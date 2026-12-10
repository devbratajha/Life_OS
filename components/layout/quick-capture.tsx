"use client";

import { Plus } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CaptureComposer } from "@/components/inbox/capture-composer";
import { TaskContextProvider } from "@/components/tasks/task-context";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils/cn";

const Ctx = createContext<{ open: () => void } | null>(null);

/** Global Quick Capture dialog. Opens from the sidebar, the mobile button, or the "C" key. */
export function QuickCaptureProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // Set when the dialog opens (never during render, which would break prerendering).
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  // The user's profile timezone (dates are interpreted in it on the server too).
  const [timezone, setTimezone] = useState<string | null>(null);

  const value = useMemo(
    () => ({
      open: () => {
        setOpenedAt(new Date().toISOString());
        setOpen(true);
        api<{ timezone: string }>("/api/profile")
          .then((p) => setTimezone(p.timezone))
          .catch(() => setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone));
      },
    }),
    [],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = target?.closest("input, textarea, select, [contenteditable=true]");
      if (
        e.key.toLowerCase() === "c" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !typing &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        value.open();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [value]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Quick capture"
        description="Type, paste, upload or speak. AI finds the tasks; you approve them."
        className="max-w-xl"
      >
        {openedAt && !timezone && <Spinner className="text-faint mx-auto my-8" />}
        {openedAt && timezone && (
          <TaskContextProvider timezone={timezone} now={openedAt}>
            <CaptureComposer inlineResults autoFocus />
          </TaskContextProvider>
        )}
      </Modal>
    </Ctx.Provider>
  );
}

export function useQuickCapture() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useQuickCapture must be used inside <QuickCaptureProvider>");
  return ctx;
}

export function QuickCaptureButton({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { open } = useQuickCapture();
  if (compact) {
    return (
      <button
        type="button"
        onClick={open}
        aria-label="Quick capture"
        className={cn(
          "bg-accent text-accent-fg hover:bg-accent-hover flex size-12 items-center justify-center rounded-full shadow-lg",
          className,
        )}
      >
        <Plus className="size-6" />
      </button>
    );
  }
  return (
    <Button onClick={open} className={cn("w-full justify-center", className)}>
      <Plus className="size-4" aria-hidden />
      Quick capture
      <kbd className="ml-auto hidden rounded border border-white/25 px-1.5 text-[11px] font-normal opacity-80 lg:inline">C</kbd>
    </Button>
  );
}
