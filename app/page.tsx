import { ArrowRight, Check, FileText, ImageIcon, Mic, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/layout/brand";
import { LinkButton } from "@/components/ui/button";

const STEPS = [
  {
    icon: Sparkles,
    title: "Capture anything",
    body: "Type a thought, paste a message, upload a screenshot of a notice or a photo of a bill, or just say it.",
  },
  {
    icon: Check,
    title: "AI drafts the tasks",
    body: "Deadlines, categories, priorities and amounts are pulled out, and unclear dates are flagged rather than guessed.",
  },
  {
    icon: ShieldCheck,
    title: "You stay in control",
    body: "Every suggestion waits for your approval. Edit or reject anything before it reaches your list.",
  },
];

export default function Landing() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <Brand />
        <nav className="flex items-center gap-2">
          <LinkButton href="/login" variant="ghost">
            Sign in
          </LinkButton>
          <LinkButton href="/signup">Get started</LinkButton>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-5">
        <section className="grid items-center gap-12 py-14 md:grid-cols-[1.1fr_1fr] md:py-24">
          <div>
            <h1 className="text-fg text-4xl leading-[1.1] font-semibold tracking-tight sm:text-5xl">
              Stop organising.
              <br />
              Just tell LifeOS.
            </h1>
            <p className="text-muted mt-5 max-w-md text-[17px] leading-relaxed">
              Deadlines arrive in screenshots, bills, chats and passing thoughts. Drop them into one inbox and get a clean,
              prioritised task list that you approve.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href="/signup" size="lg">
                Create free account <ArrowRight className="size-4" aria-hidden />
              </LinkButton>
              <LinkButton href="/login" size="lg" variant="secondary">
                Sign in
              </LinkButton>
            </div>
          </div>

          {/* Illustration of the capture → review flow (static, not user data) */}
          <div aria-hidden className="border-line bg-surface rounded-2xl border p-4 shadow-sm">
            <div className="border-line bg-canvas text-muted rounded-xl border p-3 text-[13px]">
              <div className="text-faint mb-2 flex gap-3 text-xs">
                <span className="text-fg flex items-center gap-1">
                  <FileText className="size-3.5" /> Write
                </span>
                <span className="flex items-center gap-1">
                  <ImageIcon className="size-3.5" /> Image
                </span>
                <span className="flex items-center gap-1">
                  <Mic className="size-3.5" /> Voice
                </span>
              </div>
              Electricity bill of Rs. 1450 due Dec 15. Also submit ML assignment by Friday, it&apos;s important
            </div>
            <div className="mt-3 space-y-2">
              {[
                { t: "Pay electricity bill", m: "Dec 15 · Finance · ₹1,450" },
                { t: "Submit ML assignment", m: "Friday · Academics · High" },
              ].map((x) => (
                <div key={x.t} className="border-line flex items-center justify-between rounded-xl border px-3 py-2.5">
                  <div>
                    <p className="text-fg text-sm font-medium">{x.t}</p>
                    <p className="text-muted text-xs">{x.m}</p>
                  </div>
                  <span className="bg-accent text-accent-fg rounded-md px-2 py-1 text-xs font-medium">Approve</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-line grid gap-6 border-t py-14 sm:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.title}>
              <s.icon className="text-accent size-5" aria-hidden />
              <h2 className="text-fg mt-3 text-[15px] font-semibold">{s.title}</h2>
              <p className="text-muted mt-1.5 text-sm leading-relaxed">{s.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-line text-faint mx-auto max-w-5xl border-t px-5 py-6 text-xs">
        LifeOS · Your data is private to your account.{" "}
        <Link href="/login" className="hover:text-fg">
          Sign in
        </Link>
      </footer>
    </div>
  );
}
