"use client";

import { TriangleAlert } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";

/** Shown when a page fails to load (e.g. database unreachable). Layout and navigation stay usable. */
export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-col items-center py-20 text-center" role="alert">
      <TriangleAlert className="text-warn size-8" aria-hidden />
      <h1 className="mt-4 text-lg font-semibold">Something went wrong loading this page</h1>
      <p className="text-muted mt-1 max-w-sm text-sm">
        Your data is safe. This is usually a temporary connection problem. Try again in a moment.
      </p>
      <div className="mt-6 flex gap-2">
        <Button onClick={reset}>Try again</Button>
        <LinkButton href="/dashboard" variant="secondary">
          Dashboard
        </LinkButton>
      </div>
    </div>
  );
}
