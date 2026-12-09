import { Compass } from "lucide-react";
import { LinkButton } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Compass className="text-faint size-8" aria-hidden />
      <h1 className="mt-4 text-lg font-semibold">Page not found</h1>
      <p className="text-muted mt-1 text-sm">That page doesn&apos;t exist or has moved.</p>
      <LinkButton href="/dashboard" className="mt-6">
        Go to dashboard
      </LinkButton>
    </div>
  );
}
