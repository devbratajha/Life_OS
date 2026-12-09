import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "@/components/layout/brand";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center px-4 py-10 sm:justify-center">
      <Link href="/" className="mb-8" aria-label="LifeOS home">
        <Brand />
      </Link>
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 sm:p-8">{children}</div>
    </div>
  );
}
