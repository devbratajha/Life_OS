import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarContent } from "@/components/calendar/calendar-content";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <>
      <PageHeader title="Calendar" description="Your deadlines by day." />
      <Suspense fallback={<Skeleton className="h-[32rem] w-full rounded-xl" />}>
        <CalendarContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
