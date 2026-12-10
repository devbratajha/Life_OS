# LifeOS: Handover and Setup Guide

This guide is for the person taking over LifeOS. It explains what has been built, which tools it uses, exactly how to run it on your own laptop, how to deploy it, and what is still left to do. Follow the steps in order; each one says what you should see when it worked.

> **In one sentence:** the application is complete and tested. To make it fully work you need to (1) create three free accounts (Google AI Studio, Supabase, Vercel), (2) put their keys in the right places, and (3) run one command that creates the database tables. No code changes are needed.

---

## 1. What LifeOS is

LifeOS is a web app where you drop in anything you need to remember (a typed note, a screenshot of an assignment notice, a photo of a bill, a voice memo) and AI turns it into tasks with a deadline, category, priority and amount. Nothing is added automatically: every AI suggestion waits in a review queue until you **approve**, **edit**, or **reject** it. Approved tasks appear on a dashboard, task list, calendar and in reminders.

## 2. What has been done

### Features (all working and tested)

| Area            | Details                                                                                                                                                                                                                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts        | Sign up, log in, log out, stays logged in, every page and API is protected, each user sees only their own data                                                                                                                                                                                                   |
| Universal inbox | Type or paste text, paste or upload images (JPG/PNG/WebP/HEIC; large photos are compressed in the browser automatically), speak (voice to text in Chrome/Edge/Safari), share from other apps on Android (installable app)                                                                                        |
| AI extraction   | Google Gemini reads text and images and returns tasks with title, notes, deadline (date or date + time), category, priority, amount/currency and a confidence score. Several tasks per input. Plain chit-chat produces no tasks. Unclear dates (“next Friday”) are flagged for you to confirm instead of guessed |
| Review queue    | Approve, edit-then-approve, reject, approve all, undo, restore rejected suggestions, warning when a suggestion looks like a task you already have                                                                                                                                                                |
| Dashboard       | Greeting, plain summary of your day, counts (due today, overdue, next 7 days, open, completed), today’s priorities, coming up, weekly review with optional AI-written recap, recent activity, quick capture box                                                                                                  |
| Tasks           | Create manually (no AI needed), edit, delete, complete, reopen; filter by status, category, priority; sort by deadline, priority, newest; search                                                                                                                                                                 |
| Calendar        | Month view of deadlines                                                                                                                                                                                                                                                                                          |
| Search          | Database search over tasks and original notes, plus **Ask AI** which understands sentences like “finance tasks due this week”                                                                                                                                                                                    |
| Reminders       | Notification bell with “coming up”, “due today” and “overdue” reminders; lead time and overdue alerts set in Settings; created when you open the app and by a daily scheduled job                                                                                                                                |
| Reliability     | Your input is saved before AI runs; if AI fails you can retry; duplicate submissions are detected; per-user limits stop runaway AI usage                                                                                                                                                                         |
| Security        | Database-level Row Level Security, private image storage, server-only secret keys, all inputs validated, AI output treated as untrusted and validated                                                                                                                                                            |

### Quality checks that were run

| Check                                                                                                                                                                                                     | Result                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Unit tests (44): dates and timezones, AI output validation, sorting, reminders, duplicate detection, input validation                                                                                     | all pass                                             |
| Database integration tests (10) against real Postgres: users can't see each other's data, AI tasks can't be auto-approved, task lifecycle rules, deleting captures, atomic rate limiting, private storage | all pass                                             |
| End-to-end browser tests (18), including the full journey _register → log in → capture → AI extraction → approve → dashboard → complete_, image upload, AI outage, security, mobile layout                | all pass                                             |
| TypeScript, ESLint, Prettier, production build                                                                                                                                                            | clean                                                |
| GitHub Actions CI on a fresh machine                                                                                                                                                                      | runs all of the above on every push                  |
| Fresh clone of the GitHub repo set up from scratch                                                                                                                                                        | builds and passes                                    |
| Independent code review                                                                                                                                                                                   | 12 findings, all fixed or documented (see section 9) |

**Important:** automated tests use a built-in _fake_ AI so they are free and repeatable. The real Gemini connection is written and wired in, but it has **not yet been tried with a real API key** (see section 8).

## 3. Tools and software used

### You must install these (on the laptop)

| Software               | Version                                                    | Why                                                                                                                                                                 | Get it                                         |
| ---------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| **Node.js**            | 20.9 or newer (24 LTS recommended; repo has `.nvmrc` = 24) | Runs the app and all tools                                                                                                                                          | https://nodejs.org                             |
| **Git**                | any recent                                                 | Download the code                                                                                                                                                   | https://git-scm.com                            |
| **VS Code** (optional) | any                                                        | Editor                                                                                                                                                              | https://code.visualstudio.com                  |
| **Docker Desktop**     | any recent                                                 | _Only_ for running the database on your own laptop (Option A). Not needed if you only deploy online (Option B). On Windows it needs WSL 2; the installer offers it. | https://www.docker.com/products/docker-desktop |

npm comes with Node.js. Everything else (Next.js, Supabase CLI, Playwright…) is installed automatically by `npm install` into the project folder.

### Accounts you need (all have free tiers)

| Account                               | Used for                                            | Needed for                        |
| ------------------------------------- | --------------------------------------------------- | --------------------------------- |
| **Google AI Studio** (Google account) | Gemini API key: the AI                              | Both options                      |
| **Supabase**                          | Hosted database, login system, image storage        | Option B (deploy)                 |
| **Vercel** (sign in with GitHub)      | Hosting the website                                 | Option B (deploy)                 |
| **GitHub**                            | Code repository: https://github.com/vedcoder/lifeos | Option B (Vercel deploys from it) |

### Libraries and frameworks inside the project

| Purpose                                               | Technology (version)                                                                                                            |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Web framework (frontend + backend API in one project) | Next.js 16.5.1 (App Router, Route Handlers, Cache Components), React 19.3, TypeScript 5.9                                       |
| Styling and icons                                     | Tailwind CSS 4.3, Lucide icons                                                                                                  |
| Database, login, file storage                         | Supabase: PostgreSQL 17, Supabase Auth, Supabase Storage; `@supabase/supabase-js` 2.120, `@supabase/ssr` 0.12; Supabase CLI 3.5 |
| AI                                                    | Google Gemini via `@google/genai` 3.8 (default model `gemini-3.8-flash`) with structured JSON output                            |
| Validation and forms                                  | Zod 4.6, React Hook Form 7.93                                                                                                   |
| Voice input                                           | Browser Web Speech API (built into Chrome, Edge, Safari)                                                                        |
| Tests                                                 | Vitest 5.1 (unit + database), Playwright 1.65 (browser end-to-end)                                                              |
| Code quality                                          | ESLint 10, Prettier 3                                                                                                           |
| Automation                                            | GitHub Actions (CI), Vercel Cron (daily reminder job)                                                                           |

## 4. How the project is organised

```
app/                    pages and API endpoints
  (auth)/               login and sign-up pages
  (dashboard)/          dashboard, inbox, tasks, calendar, search, settings
  api/                  backend endpoints (captures, extract, tasks, search, notifications, profile, cron)
components/             interface building blocks, grouped by feature
lib/
  gemini/               AI prompt (versioned), AI client, output checking, AI search, AI summary
  services/             all database reads/writes
  validation/           input/output rules (Zod)
  dates.ts              timezone and deadline logic
supabase/migrations/    the database definition (tables, security rules, storage) - run once per database
tests/                  unit, integration and end-to-end tests
docs/SETUP_GUIDE.md     this file
README.md               technical reference (architecture, API, security)
```

Secrets are **never** in the code. They live in a file called `.env.local` on your laptop (git ignores it) and in Vercel’s settings when deployed. `.env.example` lists every setting with explanations.

---

## 5. Step 0: Get the code and install (do this first, for both options)

Open a terminal (macOS: Terminal; Windows: PowerShell) in the folder where you keep projects:

```bash
git clone https://github.com/vedcoder/lifeos.git
cd lifeos
node -v          # must print v20.9 or higher (v24.x recommended)
npm install      # 1-3 minutes
```

✅ You should see `found 0 vulnerabilities` at the end of `npm install`.

### Get a Gemini API key (needed for AI)

1. Go to https://aistudio.google.com/apikey and sign in with a Google account.
2. Click **Create API key** and copy it (starts with `AIza…`).
3. Keep it private: never commit it or paste it in chat or GitHub.

---

## 6. Option A: Run everything on your laptop

Use this to develop or to demo offline-ish. The database runs inside Docker on your machine.

1. **Start Docker Desktop** and wait until it says it is running.
2. In the `lifeos` folder:
   ```bash
   npm run db:start
   ```
   The first time it downloads the database images (a few minutes). It then creates all tables automatically from `supabase/migrations/`.
   ✅ It ends by printing URLs and keys, including **API URL** `http://127.0.0.1:54321` and a **Publishable key** `sb_publishable_…`. (Run `npx supabase status` any time to see them again.)
3. Create your settings file:
   - macOS/Linux: `cp .env.example .env.local`
   - Windows PowerShell: `Copy-Item .env.example .env.local`

   Open `.env.local` and fill in:

   ```ini
   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<the Publishable key from step 2>
   GEMINI_API_KEY=<your Gemini key>
   ```

   Leave the other lines as they are (they're optional locally).

4. Start the app:
   ```bash
   npm run dev
   ```
   ✅ Open http://localhost:3000. You should see the LifeOS landing page.
5. Click **Get started**, create an account (any email works locally; no confirmation email is needed), and you land on the dashboard.
6. Test it with the demo in section 10.

Handy local addresses: database browser (Supabase Studio) http://127.0.0.1:54323 · captured emails (Mailpit) http://127.0.0.1:54324.

To stop: `Ctrl + C` in the terminal for the app, `npm run db:stop` for the database. Your data stays until you run `npm run db:reset` (which wipes it).

---

## 7. Option B: Deploy it online (Vercel + Supabase)

The result is a public link that works from any laptop or phone. Docker is **not** needed.

### B1. Create the Supabase project (database)

1. Go to https://supabase.com → sign up → **New project**. Pick a name, set a **database password** (save it), choose the region closest to your users (e.g. Mumbai), free plan.
2. Wait for it to finish setting up (~2 minutes).
3. Note the **Project ref**: the short ID in the dashboard URL `https://supabase.com/dashboard/project/<project-ref>`.

### B2. Create the database tables (run once)

In the `lifeos` folder on your laptop:

```bash
npx supabase login                               # opens the browser to authorise
npx supabase link --project-ref <project-ref>    # asks for the database password from B1
npx supabase db push                             # creates all tables, security rules and image storage
```

✅ `db push` lists the two migration files (`20261209000000_initial_schema.sql`, `20261211000000_hardening.sql`) and finishes without errors. In Supabase → **Table Editor** you should now see `profiles`, `captures`, `tasks`, `notifications`, `ai_requests`; in **Storage**, a private bucket `captures`.

### B3. Fix the sign-up email (important, or nobody can sign up)

Supabase requires new users to click a confirmation email, but its built-in email sender only delivers to your own Supabase team members and only a few emails per hour. Pick one:

- **Simplest (for demos/testing):** Supabase → **Authentication** → **Sign In / Providers** → **Email** → turn **off** “Confirm email” → Save. Users can then sign up and use the app immediately.
- **For real users:** keep confirmation on and set up your own email provider under **Authentication → Emails → SMTP Settings** (e.g. Resend, Brevo, or SendGrid free tiers).

### B4. Copy the Supabase keys

Supabase → **Project Settings** → **API Keys** (and **Data API** for the URL). You need:

| Name in Supabase                                          | Goes into                                     |
| --------------------------------------------------------- | --------------------------------------------- |
| Project URL                                               | `NEXT_PUBLIC_SUPABASE_URL`                    |
| Publishable key (`sb_publishable_…`) or legacy `anon` key | `NEXT_PUBLIC_SUPABASE_ANON_KEY`               |
| Secret key (`sb_secret_…`) or legacy `service_role` key   | `SUPABASE_SERVICE_ROLE_KEY`, **keep private** |

### B5. Deploy on Vercel

1. Go to https://vercel.com → sign up with GitHub → **Add New… → Project** → import **vedcoder/lifeos** (if it isn't listed, click “Adjust GitHub App Permissions” and allow the repo).
2. Framework is detected as **Next.js**; leave build settings as they are.
3. Open **Environment Variables** and add all five:

   | Key                             | Value                                                |
   | ------------------------------- | ---------------------------------------------------- |
   | `NEXT_PUBLIC_SUPABASE_URL`      | Project URL from B4                                  |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable/anon key from B4                         |
   | `SUPABASE_SERVICE_ROLE_KEY`     | Secret/service_role key from B4                      |
   | `GEMINI_API_KEY`                | Your Gemini key                                      |
   | `CRON_SECRET`                   | Any long random text, e.g. 40 random letters/numbers |

   Do **not** add `LIFEOS_FAKE_AI` (testing only).

4. Click **Deploy**. ✅ After ~2 minutes you get a URL like `https://lifeos-xxxx.vercel.app`.

If you add or change environment variables later, go to **Deployments → ⋯ → Redeploy**, because changes only apply to new deployments.

### B6. Tell Supabase your website address

Supabase → **Authentication** → **URL Configuration**:

- **Site URL:** `https://lifeos-xxxx.vercel.app` (your Vercel URL)
- **Redirect URLs:** add `https://lifeos-xxxx.vercel.app/**`

Without this, email confirmation links point to `localhost` and fail.

### B7. Check the deployment

Open your Vercel URL and go through section 10. Also check Vercel → your project → **Settings → Cron Jobs**: you should see `/api/cron/reminders` scheduled daily.

From now on, every `git push` to `main` redeploys automatically.

---

## 8. What is left to do

### Required to make it fully work (needs your accounts; no code changes)

| #   | Task                                                                                 | How                                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Get a Gemini API key                                                                 | Section 5                                                                                                                                                                                                           |
| 2   | **Try the real AI once** with the demo in section 10. Not yet tested with a real key | If you get a “model not found” or similar error, open https://aistudio.google.com, check which Flash model your key can use, and set `GEMINI_MODEL=<that model id>` in `.env.local` / Vercel. No code change needed |
| 3   | Create the Supabase project and push the database                                    | Sections B1-B2                                                                                                                                                                                                      |
| 4   | Fix sign-up emails                                                                   | Section B3                                                                                                                                                                                                          |
| 5   | Deploy on Vercel and add the 5 variables                                             | Sections B4-B5                                                                                                                                                                                                      |
| 6   | Set the auth URLs                                                                    | Section B6                                                                                                                                                                                                          |

### Optional improvements (not required)

- **Bot protection** if the sign-up link is shared publicly: Supabase → Authentication → Attack Protection → enable CAPTCHA (each account is already limited to 8 AI calls/minute and 200/day).
- **Push or email reminders.** Reminders currently show inside the app. The daily job runs at 02:30 UTC (8 AM in India), because Vercel's free plan allows one scheduled run per day. Reminders are also refreshed every time the app is opened.
- **Voice input in Firefox:** Firefox doesn't support the browser speech API; users can type instead.
- **Custom domain** in Vercel → Settings → Domains.

---

## 9. Review findings that were fixed

An independent review of the whole codebase was done before handover. All confirmed issues were fixed and covered by tests:

| Issue                                                                              | Fix                                                                                     |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Deleting a capture that had tasks failed (database rule blocked it)                | Rule corrected; deleted captures keep their approved tasks                              |
| Phone photos over 4.5 MB would be rejected by Vercel                               | Large photos are compressed in the browser before upload (limit 4 MB)                   |
| A very slow AI response could exceed Vercel’s 60 s limit and leave a capture stuck | AI time budget kept under the limit; stuck captures show a Retry button after 2 minutes |
| Re-submitting after an AI failure said “no tasks found”                            | It now retries the AI                                                                   |
| Many requests at once could slip past the rate limit                               | Limit enforced atomically in the database; uploads are limited too                      |
| Confirmation links opened on another device showed no message                      | Login page explains it                                                                  |
| “Approve all” failed above 50 suggestions; its message ignored failures            | Limit raised to the queue size; message reports failures                                |
| Quick Capture used the device’s timezone instead of the profile’s                  | Uses the profile timezone                                                               |
| Hosted databases might not grant table access automatically                        | Explicit permissions added in a migration                                               |
| A missing `.env.local` showed a blank error                                        | Shows a “setup needed” page explaining what to do                                       |

---

## 10. Demo / acceptance test (do this after setup)

| #   | Do this                                                                                                         | You should see                                                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | Dashboard → type _Submit my machine learning assignment by December 12. It is important._ → **Capture**         | One suggestion: Academics, High priority, Dec 12. Click **Approve**; it appears under _Coming up_ / _Today's priorities_ |
| 2   | Inbox → **Image** → upload a photo of an electricity bill                                                       | A Finance task with the amount and due date (if visible on the bill). Nothing invented if they aren't there              |
| 3   | Type _Buy groceries tomorrow, submit my project on Friday and call my professor next Monday._                   | Three separate suggestions; “next Monday” is flagged to confirm. Approve/edit/reject each one                            |
| 4   | Inbox → **Voice** → click the mic → say _Remind me to complete my DSA assignment tomorrow_ (Chrome/Edge/Safari) | The words appear as text; click **Capture** to get the suggestion                                                        |
| 5   | My Tasks → filter **Category: Finance** → tick a task's circle                                                  | The task is completed; dashboard _Completed_ count goes up                                                               |
| 6   | Type _The weather is beautiful today._                                                                          | “No actionable tasks found.” Nothing is added                                                                            |
| 7   | Search → type _finance tasks due this week_ → **Ask AI**                                                        | Filters are filled in automatically and matching tasks are listed                                                        |

---

## 11. Troubleshooting

| Problem                                                               | Cause → fix                                                                                                          |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Page says **“LifeOS isn't configured yet”**                           | `.env.local` missing/incomplete (local) or Vercel variables missing → fill them in, restart `npm run dev` / redeploy |
| `npm run db:start` fails with a Docker error                          | Docker Desktop isn't running → start it and wait until it's ready, then retry                                        |
| `npm run db:start` says ports are in use                              | Another Supabase project is running → `npx supabase stop --all`, then retry                                          |
| Capture says **“AI extraction isn't configured yet”**                 | `GEMINI_API_KEY` missing → add it, restart/redeploy. Your capture is saved; click **Retry** in the Inbox             |
| AI error **“API key is invalid or lacks access”**                     | Wrong key or the model isn't enabled for it → check the key; set `GEMINI_MODEL` (section 8)                          |
| **“The AI service is busy”**                                          | Gemini free-tier rate limit → wait a minute, click **Retry**                                                         |
| Sign-up says **“Check your email”** but no email arrives              | Section B3: turn off “Confirm email” or set up SMTP                                                                  |
| Confirmation link opens `localhost`                                   | Section B6: set Site URL and Redirect URLs                                                                           |
| After logging in, pages show “Something went wrong loading this page” | Database tables not created → run `npx supabase db push` (section B2) and check the Table Editor                     |
| `node` version error during `npm install`                             | Install Node.js 20.9+ (24 LTS recommended)                                                                           |
| Voice tab says it's not supported                                     | Use Chrome, Edge or Safari, and allow microphone access                                                              |
| Images upload but AI finds nothing                                    | The image may be too blurry; add a short note in the text box describing it                                          |

## 12. Useful commands

| Command                                                   | What it does                                                                       |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `npm run dev`                                             | Start the app for development at http://localhost:3000                             |
| `npm run build` then `npm start`                          | Production build and run                                                           |
| `npm run db:start` / `db:stop` / `db:status` / `db:reset` | Local database (Docker)                                                            |
| `npm test`                                                | Unit + database tests (database tests need `db:start`)                             |
| `npm run test:e2e`                                        | Full browser tests (needs `db:start`; first run `npx playwright install chromium`) |
| `npm run lint` · `npm run typecheck` · `npm run format`   | Code checks and formatting                                                         |
| `npx supabase db push`                                    | Apply new database migrations to the linked cloud project                          |

For deeper technical details (architecture, API endpoints, security model, database schema) see [`README.md`](../README.md).
