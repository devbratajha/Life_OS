import type { Metadata } from "next";
import { Suspense } from "react";
import { CaptureComposer } from "@/components/inbox/capture-composer";
import { InboxContent } from "@/components/inbox/inbox-content";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Inbox" };

export default function InboxPage() {
  return (
    <>
      <PageHeader title="Inbox" description="Send LifeOS anything (notes, screenshots, bills, voice memos) and review what it finds." />
      <CaptureComposer />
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
