import type { Metadata } from "next";
import { Suspense } from "react";
import { CaptureComposer } from "@/components/inbox/capture-composer";
import { InboxContent } from "@/components/inbox/inbox-content";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton, Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Inbox" };

export default function InboxPage({ searchParams }: PageProps<"/inbox">) {
  return (
    <>
      <PageHeader
        title="Inbox"
        description="Send LifeOS anything (notes, screenshots, bills, voice memos) and review what it finds."
      />
      {/* Placeholder (not a live composer) so typed input is never lost when the real one mounts. */}
      <Suspense fallback={<Skeleton className="h-[164px] w-full rounded-xl" />}>
        <SharedComposer searchParams={searchParams} />
      </Suspense>
      <Suspense
        fallback={
          <div className="mt-10">
            <ListSkeleton rows={3} />
          </div>
        }
      >
        <InboxContent />
      </Suspense>
    </>
  );
}

/** Pre-fills the composer with content shared from another app (PWA share target). */
async function SharedComposer({ searchParams }: { searchParams: PageProps<"/inbox">["searchParams"] }) {
  const p = await searchParams;
  const pick = (k: string) => (typeof p[k] === "string" ? (p[k] as string).trim() : "");
  const shared = [pick("title"), pick("text"), pick("url")].filter(Boolean).join("\n").slice(0, 10_000);
  return <CaptureComposer initialText={shared} autoFocus={Boolean(shared)} />;
}
