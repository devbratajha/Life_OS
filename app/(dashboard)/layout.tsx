import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { InboxBadge } from "@/components/layout/inbox-badge";
import { UserMenu, UserMenuSkeleton } from "@/components/layout/user-menu";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell
      userMenu={
        <Suspense fallback={<UserMenuSkeleton />}>
          <UserMenu />
        </Suspense>
      }
      inboxBadge={
        <Suspense fallback={null}>
          <InboxBadge />
        </Suspense>
      }
      headerActions={null}
    >
      {children}
    </AppShell>
  );
}
