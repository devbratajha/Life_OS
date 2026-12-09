import type { ReactNode } from "react";

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-fg text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-muted mt-1 text-[15px]">{description}</p>}
      </div>
      {action}
    </header>
  );
}
