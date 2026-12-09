import { ArrowRight, Check, FileText, ImageIcon, Mic, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/layout/brand";
import { LinkButton } from "@/components/ui/button";

const STEPS = [
  { icon: Sparkles, title: "Capture anything", body: "Type a thought, paste a message, upload a screenshot of a notice or a photo of a bill, or just say it." },
  { icon: Check, title: "AI drafts the tasks", body: "Deadlines, categories, priorities and amounts are pulled out, and unclear dates are flagged rather than guessed." },
  { icon: ShieldCheck, title: "You stay in control", body: "Every suggestion waits for your approval. Edit or reject anything before it reaches your list." },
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
            <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight text-fg sm:text-5xl">
              Stop organising.
              <br />
              Just tell LifeOS.
            </h1>
            <p className="mt-5 max-w-md text-[17px] leading-relaxed text-muted">
              Deadlines arrive in screenshots, bills, chats and passing thoughts. Drop them into one inbox and get a clean, prioritised task list
              that you approve.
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
          <div aria-hidden className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
            <div className="rounded-xl border border-line bg-canvas p-3 text-[13px] text-muted">
              <div className="mb-2 flex gap-3 text-xs text-faint">
                <span className="flex items-center gap-1 text-fg">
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
                <div key={x.t} className="flex items-center justify-between rounded-xl border border-line px-3 py-2.5">
                  <div>
                    <p className="text-sm font-medium text-fg">{x.t}</p>
                    <p className="text-xs text-muted">{x.m}</p>
                  </div>
                  <span className="rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-fg">Approve</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-6 border-t border-line py-14 sm:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.title}>
              <s.icon className="size-5 text-accent" aria-hidden />
              <h2 className="mt-3 text-[15px] font-semibold text-fg">{s.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="mx-auto max-w-5xl border-t border-line px-5 py-6 text-xs text-faint">
        LifeOS · Your data is private to your account. <Link href="/login" className="hover:text-fg">Sign in</Link>
      </footer>
    </div>
  );
}
