import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { TasksContent } from "@/components/tasks/tasks-content";
import { ListSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "My Tasks" };

export default function TasksPage({ searchParams }: PageProps<"/tasks">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="My Tasks" description="Everything you've approved or added." />
          <ListSkeleton rows={6} />
        </>
      }
    >
      <TasksContent searchParams={searchParams} />
    </Suspense>
  );
}
