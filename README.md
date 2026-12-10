# LifeOS

**An AI-powered personal assistant for everything you need to remember.** Drop in anything that needs doing (a typed note, a screenshot of an assignment notice, a photo of a bill, or a voice memo) and LifeOS extracts structured tasks with deadlines, categories, priorities and amounts. **Nothing reaches your task list until you approve it.**

![CI](https://github.com/vedcoder/lifeos/actions/workflows/ci.yml/badge.svg)

> **Setting this up on a new machine or deploying it? Start with [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md):** a step-by-step handover guide with every tool, account, key and command.

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Database](#database)
- [AI integration](#ai-integration)
- [Security](#security)
- [Local development](#local-development)
- [Testing](#testing)
- [Deployment](#deployment-vercel--supabase)
- [Demo script](#demo-script)
- [API reference](#api-reference)
- [Status and roadmap](#status-and-roadmap)

## Features

| Area                  | What it does                                                                                                                                                                                                                                                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Universal inbox**   | Capture by typing, pasting (text _or_ images), uploading screenshots/bills (JPG, PNG, WebP, HEIC; large photos are compressed in the browser to fit the 4 MB upload limit), or speaking (Web Speech API, with an editable transcript). Installable as a PWA with a **share target**, so on Android you can share text or links from any app into LifeOS. |
| **AI extraction**     | Gemini turns captures into tasks: title, notes, deadline (date-only or timed), category, priority, amount and currency, plus a confidence score. Multiple tasks per capture. Non-actionable input produces nothing.                                                                                                                                      |
| **Approval workflow** | Every AI suggestion is **pending** until you approve, edit-and-approve, or reject it. Bulk approve, undo, restore rejected suggestions. Warnings for ambiguous dates ("next Friday") and likely duplicates.                                                                                                                                              |
| **Dashboard**         | Timezone-aware greeting, a plain-language summary of your day, stats (due today, overdue, next 7 days, open, completed), today's priorities, upcoming deadlines, weekly review with an optional AI-written recap, recent activity, inline quick capture.                                                                                                 |
| **Task management**   | Works without AI: create, edit, delete, complete, reopen. Filter by status, category, priority; sort by deadline, priority or newest; grouped by urgency. Filters live in the URL.                                                                                                                                                                       |
| **Calendar**          | Month view of deadlines with per-day detail.                                                                                                                                                                                                                                                                                                             |
| **Search**            | Database search across tasks and original captured text, with status, category and date-range filters. **Ask AI** interprets plain English ("finance tasks due this week") into filters, but only when you ask.                                                                                                                                          |
| **Reminders**         | In-app notification centre with due-soon, due-today and overdue reminders, configurable lead time and overdue alerts. Generated idempotently on page load **and** by a daily scheduled job (Vercel Cron).                                                                                                                                                |
| **Resilience**        | Captures are saved before AI runs; if extraction fails they're kept and can be retried. The app stays fully usable without an AI key.                                                                                                                                                                                                                    |

## Architecture

One Next.js 16 project serves both the UI and the API (Route Handlers); there is no separate backend server.

```
                 ┌────────────────────────────── Next.js (Node.js runtime) ───────────────────────────────┐
Browser ───────► │ proxy.ts: refreshes the Supabase session cookie, redirects signed-out users            │
  │              │                                                                                        │
  │  pages       │ Server Components ──► lib/services/* ──► Supabase as the signed-in user (RLS)          │
  │              │                                                                                        │
  │  fetch       │ app/api/* Route Handlers                                                               │
  └────────────► │   withAuth → Zod-validate input → lib/services/*                                       │
                 │                                    ├─► Supabase Postgres / Storage (RLS)               │
                 │                                    └─► lib/gemini/* ─► Gemini ─► Zod-validate output   │
                 └────────────────────────────────────────────────────────────────────────────────────────┘
Vercel Cron ───► /api/cron/reminders (secret-protected, service role) ──► notifications
```

**Request flow for a capture:**

1. The browser sends text (JSON) or an image (multipart) to `POST /api/captures`.
2. The handler authenticates and validates the input. Images are checked by magic bytes and stored in a private bucket under `<user_id>/`.
3. The original capture row is saved first, so nothing is lost. Duplicate submissions within 10 minutes are detected by content hash.
4. The capture is claimed atomically (`pending|failed → processing`) so concurrent retries can't run the AI twice, and the per-user AI rate limit is checked.
5. Gemini receives the content, the user's local date and time, and a 21-day reference calendar, and returns JSON matching a schema.
6. The output is re-validated with Zod and normalised: timezone-correct UTC conversion, past or unresolved dates flagged, duplicates within the response dropped.
7. Tasks are inserted as `pending`, keyed on `(capture_id, extraction_index)` so retries can't duplicate them.
8. The client shows the suggestions. Approve, edit or reject each call its own API endpoint.

```
app/
  (auth)/login, signup        auth screens
  (dashboard)/…               dashboard, inbox, tasks, calendar, search, settings
  api/…                       Route Handlers (see API reference)
  auth/confirm, auth/signout  email confirmation + sign-out
components/                   UI by feature: approval, dashboard, inbox, tasks, layout, ui primitives
hooks/                        use-task-actions (all task mutations), use-speech-recognition
lib/
  constants.ts                categories, priorities, limits (mirrored by DB constraints)
  dates.ts                    timezone + deadline logic
  validation/schemas.ts       Zod schemas for every API input and the AI output
  gemini/                     versioned prompts, client with retry, output normalisation, NL search, summaries
  services/                   all database access (captures, tasks, profile, search, notifications, rate limit)
  tasks/                      pure logic: urgency sort, dashboard, weekly stats, duplicate detection
  notifications/reminders.ts  pure reminder rules
  supabase/                   browser, server, proxy and admin (cron-only) clients
supabase/migrations/          schema, RLS, triggers, storage bucket
tests/unit, tests/integration, tests/e2e
```

### Deadlines and timezones

Deadlines use two columns:

- **`due_date`** is the calendar day of the deadline _in the user's timezone_. Every task with a deadline has one.
- **`due_at`** is a UTC instant, set only when a specific time is known.

A date-only task is due by the end of that day and becomes overdue the next day. A timed task becomes overdue once its time passes. Each user's timezone is detected from the browser at sign-up and can be changed in Settings. All "today/overdue" logic runs in the user's timezone, never the server's.

## Database

PostgreSQL 17 via Supabase. Schema: [`supabase/migrations/`](supabase/migrations): `20261209000000_initial_schema.sql` (tables, RLS, triggers, storage) and `20261211000000_hardening.sql` (capture-deletion fix, atomic quota function, explicit grants).

```
auth.users 1─1 profiles      (full_name, timezone, reminder_lead_days, notify_overdue)
auth.users 1─* captures      (source_type, raw_text, storage_path, content_hash, extraction_status,
                              extraction_error, actionable, ai_summary, ai_model, prompt_version, attempts)
captures   1─* tasks         (title, description, due_date, due_at, deadline_ambiguous, deadline_note,
                              category, priority, priority_rank*, amount, currency, confidence,
                              status, source_type, approved_at, rejected_at, completed_at)
tasks      1─* notifications (notification_type, title, message, is_read, scheduled_at, dedupe_key)
auth.users 1─* ai_requests   (kind, created_at): rate-limit log, no content
                                                                  * generated column for sorting
```

Task lifecycle (enforced by the `tasks_guard` trigger):

```
pending ──approve──► approved ──complete──► completed
   │  ▲                  ▲                     │
reject│ restore          └──────reopen─────────┘
   ▼  │
 rejected   (kept for traceability, never shown as active)
```

## AI integration

- **Model:** `gemini-3.8-flash` by default (override with `GEMINI_MODEL`), via the official `@google/genai` SDK with `responseMimeType: application/json` and a JSON schema.
- **Prompt** ([`lib/gemini/prompt.ts`](lib/gemini/prompt.ts)): version-controlled with `PROMPT_VERSION`, which is stored on every capture. Rules cover what counts as actionable, splitting multiple tasks, category and priority definitions, "never invent missing information", relative-date rules (with ambiguity flags for phrases like "next Friday"), and prompt-injection resistance: user content is treated as data.
- **Dates:** the model gets a pre-computed calendar of the next 21 days, so it looks dates up instead of doing arithmetic.
- **Validation** ([`lib/gemini/normalize.ts`](lib/gemini/normalize.ts)): Zod checks every field. Malformed output fails safely (the capture is kept, marked failed, retryable). Past or far-future dates and unresolved deadline phrases are flagged for review.
- **Failures:** one automatic retry on 429/5xx. Errors map to clear user-facing messages, and keys and stack traces are never exposed.
- **Rate limits:** 8 AI calls per minute and 200 per day per user, plus 20 captures per minute, enforced atomically by the `consume_quota` database function.
- **Cost control:** search uses the database. The AI is only called for captures and when the user clicks _Ask AI_ or _Summarise my week_. The weekly summary receives only computed statistics, so it can't invent activity.

## Security

- **Row Level Security** on every table: users can only read and write their own rows, can't attach tasks to someone else's capture, and anonymous visitors get nothing.
- **Database-enforced rules:** AI-sourced tasks can't be inserted as approved, only valid status transitions are allowed, and lifecycle timestamps and immutable fields are server-controlled. This holds even if someone calls the Supabase API directly with their own session.
- **Private storage:** the `captures` bucket is private, with a per-user folder policy plus MIME and size limits. Images are viewed through 5-minute signed URLs.
- **Validation everywhere:** Zod on every request body and query string, magic-byte checks on uploads, UUID checks on IDs.
- **Secrets:** `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` are server-only. The service-role client is used only by the cron job, which compares its secret in constant time.
- **Logging:** errors log codes, never user content, keys or passwords.

These rules are covered by tests: [`tests/integration/database.test.ts`](tests/integration/database.test.ts) and [`tests/e2e/security.spec.ts`](tests/e2e/security.spec.ts).

## Local development

**Prerequisites:** Node.js 20+ (24 recommended), npm, Git, and [Docker Desktop](https://www.docker.com/products/docker-desktop/) running (used only for the local Supabase stack).

```bash
git clone https://github.com/vedcoder/lifeos.git
cd lifeos
npm install
npm run db:start            # starts Postgres/Auth/Storage in Docker and applies migrations (first run downloads images)
npx supabase status         # shows the local API URL and publishable key
cp .env.example .env.local  # paste the URL + publishable key, and your Gemini key
npm run dev                 # http://localhost:3000
```

On Windows, use `copy .env.example .env.local` instead of `cp`. The commands are otherwise the same in PowerShell.

Local extras: Supabase Studio at http://127.0.0.1:54323 (browse tables) and Mailpit at http://127.0.0.1:54324 (see auth emails). `npm run db:reset` re-applies migrations to an empty database.

### Environment variables

| Variable                        | Visibility | Purpose                                                                       |
| ------------------------------- | ---------- | ----------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | public     | Supabase API URL                                                              |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public     | Publishable/anon key. Safe in the browser because RLS protects data.          |
| `GEMINI_API_KEY`                | server     | [Google AI Studio → Get API key](https://aistudio.google.com/apikey)          |
| `GEMINI_MODEL`                  | server     | Optional, default `gemini-3.8-flash`                                          |
| `SUPABASE_SERVICE_ROLE_KEY`     | server     | Only for the scheduled reminder job                                           |
| `CRON_SECRET`                   | server     | Random string; Vercel sends it to the cron endpoint                           |
| `LIFEOS_FAKE_AI`                | tests only | `1` swaps Gemini for a deterministic stand-in (disabled on Vercel production) |

Without `GEMINI_API_KEY` everything except AI extraction still works: captures are saved and can be processed later, and tasks can be added manually.

### Scripts

| Command                                                   | What it does                                                   |
| --------------------------------------------------------- | -------------------------------------------------------------- |
| `npm run dev`                                             | Development server                                             |
| `npm run build` / `npm start`                             | Production build / serve                                       |
| `npm run lint` · `npm run typecheck` · `npm run format`   | ESLint · TypeScript · Prettier                                 |
| `npm test`                                                | Unit tests + database integration tests (Vitest)               |
| `npm run test:e2e`                                        | Playwright end-to-end tests (builds the app; needs `db:start`) |
| `npm run db:start` / `db:stop` / `db:reset` / `db:status` | Local Supabase                                                 |

## Testing

| Suite                                                  | Count | Covers                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------ | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit ([`tests/unit`](tests/unit))                      | 44    | Timezone and DST maths, deadline states, AI output validation (valid, malformed, past dates, duplicates, amounts), urgency sorting, dashboard and weekly stats, duplicate detection, reminders, request schemas, upload sniffing                                                                                                                                                             |
| Integration ([`tests/integration`](tests/integration)) | 10    | Against real Postgres: RLS isolation between users, sign-up profile trigger, timezone validation, lifecycle trigger, "AI tasks can't be auto-approved", idempotent extraction, private storage, anonymous access                                                                                                                                                                             |
| End-to-end ([`tests/e2e`](tests/e2e))                  | 18    | Registration → login → capture → extraction → approval → dashboard → completion; multi-task approve/edit/reject; bulk approve; non-actionable input; duplicate capture; AI outage + retry; image upload with signed URL; unsupported files; manual tasks, filters, complete/reopen; unauthenticated API access; cross-user access; invalid and oversized input; mobile layout and navigation |

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs lint, typecheck and all three suites against a fresh local Supabase stack on every push.

End-to-end tests use the deterministic fake AI so they're repeatable and free. Real Gemini behaviour is checked manually with the [demo script](#demo-script).

## Deployment (Vercel + Supabase)

1. **Create a Supabase project** at [supabase.com](https://supabase.com) (free tier is fine). Note the project ref and database password.
2. **Apply the schema** from your machine:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push        # applies supabase/migrations to the cloud database
   ```
3. **Collect keys** in Supabase → _Project Settings → API_: the project URL, the publishable/anon key, and the service-role/secret key (keep this private).
4. **Import the GitHub repo into Vercel** ([vercel.com/new](https://vercel.com/new)) and add the environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `CRON_SECRET` (any long random string, e.g. `openssl rand -hex 32`). Deploy.
5. **Configure auth redirects** in Supabase → _Authentication → URL Configuration_: set **Site URL** to your Vercel URL, and add `https://<your-app>.vercel.app/**` to **Redirect URLs**. Email confirmation is on by default in cloud projects; the confirm link returns to `/auth/confirm`.
6. **Verify:** sign up, capture "Pay electricity bill of Rs. 1450 before December 15", approve it, and check the dashboard. The reminder cron (`vercel.json`, daily at 02:30 UTC) shows under _Vercel → Settings → Cron Jobs_.

## Demo script

| #   | Do this                                                                                                                 | Expect                                                                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 1   | On the dashboard, type _"Submit my machine learning assignment by December 12. It is important."_ and press **Capture** | One suggestion: Academics, High, Dec 12. Approve it and it appears under _Coming up_ or _Today's priorities_.          |
| 2   | Inbox → **Image** → upload a photo of an electricity bill                                                               | A Finance task with the bill amount and due date, if they're visible. If the image shows no date, no date is invented. |
| 3   | Type _"Buy groceries tomorrow, submit my project on Friday and call my professor next Monday."_                         | Three separate suggestions. "Next Monday" is flagged for confirmation. Approve, edit or reject each one.               |
| 4   | Inbox → **Voice** → say _"Remind me to complete my DSA assignment tomorrow"_ (Chrome, Edge or Safari)                   | The transcript appears for review, then a suggestion follows.                                                          |
| 5   | Dashboard → _Coming up_ → My Tasks → filter **Category: Finance** → tick a task                                         | The stats update (Completed +1).                                                                                       |
| 6   | Type _"The weather is beautiful today."_                                                                                | "No actionable tasks found." Nothing is added.                                                                         |
| +   | Search → _"finance tasks due this week"_ → **Ask AI**                                                                   | Filters are set automatically and the database returns matches.                                                        |

## API reference

All endpoints need a session cookie and return `{ ok: true, data }` or `{ ok: false, error: { code, message } }` with a matching HTTP status (400, 401, 404, 409, 413, 415, 429, 502, 503).

| Method               | Path                      | Description                                                                                       |
| -------------------- | ------------------------- | ------------------------------------------------------------------------------------------------- |
| POST                 | `/api/captures`           | Save text/voice (JSON `{ text, source }`) or image (multipart `image`, `note`) and run extraction |
| GET                  | `/api/captures`           | Recent captures with extraction status                                                            |
| DELETE               | `/api/captures/:id`       | Delete a capture and its image (approved tasks are kept)                                          |
| GET                  | `/api/captures/:id/image` | Redirect to a 5-minute signed URL                                                                 |
| POST                 | `/api/extract`            | `{ captureId }`: retry extraction (idempotent)                                                    |
| GET / POST           | `/api/tasks`              | List with `view, category, priority, q, from, to, sort, limit, offset` / create manually          |
| GET / PATCH / DELETE | `/api/tasks/:id`          | Read / edit fields or `{ status: "completed" \| "approved" }` / delete                            |
| POST                 | `/api/tasks/:id/approve`  | Approve, optionally with edits (idempotent)                                                       |
| POST                 | `/api/tasks/:id/reject`   | Reject (kept for traceability)                                                                    |
| POST                 | `/api/tasks/:id/restore`  | Rejected → back to review                                                                         |
| POST                 | `/api/tasks/bulk-approve` | `{ ids }`                                                                                         |
| POST                 | `/api/search`             | `{ q, status, category, priority, from, to }`: database search                                    |
| POST                 | `/api/search/interpret`   | `{ query }`: natural language → filters (AI)                                                      |
| POST                 | `/api/summary`            | AI-written weekly review from computed stats                                                      |
| GET / PATCH          | `/api/notifications`      | Sync and list reminders / mark read                                                               |
| GET / PATCH          | `/api/profile`            | Name, timezone, reminder preferences                                                              |
| GET                  | `/api/cron/reminders`     | Scheduled job (Bearer `CRON_SECRET`)                                                              |

## Status and roadmap

**Done and verified locally** (automated tests plus manual browser checks):

- [x] Auth: sign-up, login, logout, persistent sessions, protected pages and APIs
- [x] Universal inbox: text, paste, image upload, voice, PWA share target
- [x] Extraction pipeline with validation, retries, rate limits, failure recovery
- [x] Approval workflow: approve, edit, reject, bulk, undo, restore, duplicate warnings
- [x] Dashboard, task management, calendar, search, settings
- [x] Reminders: in-app notifications, preferences, scheduled job
- [x] Weekly review, NL search
- [x] Unit, integration and end-to-end tests; CI workflow

**Needs credentials, not yet done:**

- [ ] Live Gemini check against the demo script (needs `GEMINI_API_KEY`); the extraction code path is tested with the fake AI
- [ ] Cloud deployment (needs your Supabase and Vercel accounts; see [Deployment](#deployment-vercel--supabase))

**Possible next steps:** browser and web-push notifications, email reminders, a recurring-task option, a server-side transcription fallback for browsers without the Web Speech API (e.g. Firefox).

### Known limitations

- Voice input depends on the browser's Web Speech API (Chrome, Edge, Safari). Other browsers see a message and can type instead.
- The PWA share target works where the OS supports it (Android and ChromeOS, once installed). On iOS, users copy and paste.
- HEIC images can be uploaded and read by the AI, but most browsers can't preview them before upload.
