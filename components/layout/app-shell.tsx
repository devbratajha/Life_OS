"use client";

import { Search, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Brand } from "@/components/layout/brand";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { QuickCaptureButton, QuickCaptureProvider } from "@/components/layout/quick-capture";
import { cn } from "@/lib/utils/cn";

const MOBILE_TABS = NAV_ITEMS.filter((i) => ["/dashboard", "/inbox", "/tasks", "/calendar"].includes(i.href));

/**
 * Responsive application frame: sidebar on desktop, top bar + bottom tabs on mobile.
 * Data-dependent pieces (user menu, badges) are passed in as server-rendered slots.
 */
export function AppShell({
  children,
  userMenu,
  inboxBadge,
  headerActions,
}: {
  children: ReactNode;
  userMenu: ReactNode;
  inboxBadge: ReactNode;
  headerActions: ReactNode;
}) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <QuickCaptureProvider>
      <div className="flex min-h-dvh">
        {/* Desktop sidebar */}
        <aside className="border-line bg-canvas sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r px-3 py-4 md:flex">
          <div className="flex items-center justify-between px-2">
            <Link href="/dashboard" aria-label="LifeOS home">
              <Brand />
            </Link>
            {headerActions}
          </div>
          <div className="mt-5 px-1">
            <QuickCaptureButton />
          </div>
          <nav className="mt-5 flex-1 space-y-0.5" aria-label="Main">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors",
                  isActive(item.href) ? "bg-subtle text-fg font-medium" : "text-muted hover:bg-subtle/70 hover:text-fg",
                )}
              >
                <item.icon className="size-4" aria-hidden />
                <span className="flex-1">{item.label}</span>
                {item.href === "/inbox" && inboxBadge}
              </Link>
            ))}
          </nav>
          <div className="border-line border-t pt-3">{userMenu}</div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile top bar */}
          <header className="border-line bg-canvas/90 sticky top-0 z-20 flex h-14 items-center justify-between border-b px-4 backdrop-blur md:hidden">
            <Link href="/dashboard" aria-label="LifeOS home">
              <Brand />
            </Link>
            <div className="flex items-center gap-1">
              {headerActions}
              <Link href="/search" aria-label="Search" className="text-muted hover:bg-subtle hover:text-fg rounded-lg p-2">
                <Search className="size-5" />
              </Link>
              <Link href="/settings" aria-label="Settings" className="text-muted hover:bg-subtle hover:text-fg rounded-lg p-2">
                <Settings className="size-5" />
              </Link>
            </div>
          </header>

          <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-28 sm:px-6 md:px-10 md:pt-10 md:pb-16">{children}</main>
        </div>

        {/* Mobile bottom tabs */}
        <nav
          aria-label="Main"
          className="border-line bg-surface/95 fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        >
          {MOBILE_TABS.slice(0, 2).map((item) => (
            <MobileTab
              key={item.href}
              item={item}
              active={isActive(item.href)}
              badge={item.href === "/inbox" ? inboxBadge : null}
            />
          ))}
          <div className="flex items-start justify-center">
            <QuickCaptureButton compact className="-mt-5" />
          </div>
          {MOBILE_TABS.slice(2).map((item) => (
            <MobileTab key={item.href} item={item} active={isActive(item.href)} />
          ))}
        </nav>
      </div>
    </QuickCaptureProvider>
  );
}

function MobileTab({ item, active, badge }: { item: (typeof NAV_ITEMS)[number]; active: boolean; badge?: ReactNode }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn("relative flex flex-col items-center gap-0.5 py-2 text-[11px]", active ? "text-accent" : "text-muted")}
    >
      <item.icon className="size-5" aria-hidden />
      {item.label === "My Tasks" ? "Tasks" : item.label}
      {badge && <span className="absolute top-1 right-[calc(50%-18px)]">{badge}</span>}
    </Link>
  );
}
