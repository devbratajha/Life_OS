import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { SearchContent } from "@/components/search/search-content";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <>
      <PageHeader title="Search" description="Find any task or note you've captured." />
      <Suspense fallback={<Skeleton className="h-24 w-full rounded-xl" />}>
        <SearchContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
