# LifeOS

An AI-powered personal productivity assistant. Drop in anything that needs doing (a typed note, a screenshot of an assignment notice, a photo of a bill, or a voice note) and LifeOS extracts structured tasks with deadlines, categories and priorities. Nothing reaches your task list until you approve it.

> **Status:** in active development. See [Development checklist](#development-checklist).

## Stack

| Layer | Technology |
| --- | --- |
| App (UI + API) | Next.js 16 (App Router, Route Handlers, Cache Components), React 19, TypeScript |
| Styling | Tailwind CSS 4, Lucide icons |
| Database, auth, storage | Supabase (Postgres 17, Row Level Security, private Storage) |
| AI | Google Gemini via `@google/genai`, structured JSON output validated with Zod |
| Tests | Vitest (unit + DB integration), Playwright (end-to-end) |

## Architecture

```
Browser ──► proxy.ts (refreshes session, guards pages)
   │
   ├─ Server Components ──► lib/services/* ──► Supabase (as the signed-in user, RLS enforced)
   │
   └─ fetch /api/* ──► Route Handlers ──► lib/services/* ──► Supabase
                                     └──► lib/gemini/* ──► Gemini ──► Zod validation ──► pending tasks
```

* **Pages** are Server Components that read data with the user's own session, so Row Level Security applies to every query.
* **All writes** go through Route Handlers in `app/api`, which authenticate, validate input with Zod, and call the service layer.
* **AI output is untrusted.** Gemini returns JSON matching a schema; the server re-validates it, applies date sanity rules, and stores results only as `pending` tasks.
* **The database enforces the rules too.** A trigger blocks AI-extracted tasks from being inserted as approved, allows only valid status transitions, and owns the lifecycle timestamps.

```
lib/
  constants.ts        categories, priorities, limits
  dates.ts            timezone-aware deadline logic (date-only vs timed)
  validation/         Zod schemas for API input and AI output
  gemini/             versioned prompt, Gemini client, output normalisation
  services/           database operations (captures, tasks, profile, rate limit)
  tasks/              pure logic: urgency sorting, dashboard, duplicate detection
  supabase/           browser / server / proxy clients
app/api/              Route Handlers
supabase/migrations/  SQL schema, RLS policies, triggers, storage bucket
tests/                unit, integration (local DB), e2e
```

### Deadlines and timezones

`due_date` is the calendar day of the deadline in the user's timezone; `due_at` (UTC) is set only when a time is known. Date-only tasks are due by the end of that day. Each user's timezone is detected at sign-up and editable in Settings. The AI is given a pre-computed calendar of the next 21 days, so it never does date arithmetic itself, and it flags ambiguous phrases like "next Friday" for confirmation.

## Local development

Prerequisites: Node.js 20+ and Docker Desktop (for the local Supabase stack).

```bash
npm install                 # install dependencies
npm run db:start            # start local Supabase in Docker (first run downloads images)
cp .env.example .env.local  # then fill in values (see below)
npm run dev                 # http://localhost:3000
```

`npm run db:start` prints the local API URL and publishable key; put them in `.env.local`. Local Supabase Studio runs at http://127.0.0.1:54323 and captured emails at http://127.0.0.1:54324.

### Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase API URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Publishable (anon) key; safe in the browser because RLS protects data |
| `GEMINI_API_KEY` | server only | From [Google AI Studio](https://aistudio.google.com/apikey) |
| `GEMINI_MODEL` | server only | Optional, defaults to `gemini-3.8-flash` |

Without `GEMINI_API_KEY` the app still works: captures are saved and can be retried later, and tasks can be created manually.

## API

All endpoints require a session and respond with `{ ok: true, data }` or `{ ok: false, error: { code, message } }`.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/captures` | Save text/voice (JSON) or image (multipart) and run extraction |
| GET | `/api/captures` | Recent captures with extraction status |
| DELETE | `/api/captures/:id` | Delete a capture and its image |
| GET | `/api/captures/:id/image` | Redirect to a 5-minute signed URL |
| POST | `/api/extract` | Retry extraction for a saved capture (idempotent) |
| GET / POST | `/api/tasks` | List with filters / create manually |
| GET / PATCH / DELETE | `/api/tasks/:id` | Read, edit, complete/reopen, delete |
| POST | `/api/tasks/:id/approve` | Approve a suggestion, optionally with edits (idempotent) |
| POST | `/api/tasks/:id/reject` | Reject a suggestion (kept for traceability) |
| POST | `/api/tasks/:id/restore` | Move a rejected suggestion back to review |
| POST | `/api/tasks/bulk-approve` | Approve several suggestions |
| GET / PATCH | `/api/profile` | Profile, timezone and reminder settings |

## Testing

```bash
npm test          # unit tests + database integration tests (integration needs `npm run db:start`)
npm run typecheck
npm run lint
```

## Development checklist

- [x] Phase 0: project setup, local Supabase, tooling
- [x] Database schema, RLS, lifecycle triggers, private storage (integration-tested)
- [x] Backend: captures, extraction pipeline, approval workflow, task CRUD APIs
- [ ] Phase 1: UI (layout, dashboard, inbox, tasks, review queue, auth screens)
- [ ] Phase 3: live Gemini verification (needs `GEMINI_API_KEY`)
- [ ] Phase 6–7: image and voice capture UI
- [ ] Phase 8: search, notifications, scheduled reminders
- [ ] Phase 9: Playwright end-to-end tests
- [ ] Phase 10: Vercel deployment
