import Link from "next/link";
import { CaptureHistory } from "@/components/inbox/capture-history";
import { ReviewQueue } from "@/components/approval/review-queue";
import { TaskContextProvider } from "@/components/tasks/task-context";
import { SectionHeader } from "@/components/ui/card";
import { requireContext } from "@/lib/auth";
import { listRecentCaptures } from "@/lib/services/captures";
import { getProfile } from "@/lib/services/profile";
import { getReviewQueue } from "@/lib/services/tasks";

export async function InboxContent() {
  const ctx = await requireContext();
  const [profile, queue, captures] = await Promise.all([getProfile(ctx), getReviewQueue(ctx), listRecentCaptures(ctx, 15)]);
  const now = new Date().toISOString();

  return (
    <TaskContextProvider timezone={profile.timezone} now={now}>
      <section className="mt-10" aria-labelledby="review-heading">
        <SectionHeader
          title={
            <span id="review-heading">
              Waiting for review {queue.length > 0 && <span className="text-faint">· {queue.length}</span>}
            </span>
          }
          description="AI suggestions never reach your list until you approve them."
        />
        <ReviewQueue items={queue} />
      </section>

      <section className="mt-12" aria-labelledby="history-heading">
        <SectionHeader
          title={<span id="history-heading">Recent captures</span>}
          description="Everything you've sent to LifeOS, kept even if extraction fails."
          action={
            <Link href="/tasks?view=rejected" className="text-accent text-[13px] font-medium hover:underline">
              Rejected suggestions
            </Link>
          }
        />
        <CaptureHistory captures={captures} now={now} />
      </section>
    </TaskContextProvider>
  );
}
