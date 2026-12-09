-- LifeOS initial schema
-- Tables: profiles, captures, tasks, notifications, ai_requests
-- Every user-owned table has Row Level Security; users only ever see their own rows.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.is_valid_timezone(tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = tz);
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  timezone text not null default 'UTC',
  -- Reminder preferences
  reminder_lead_days smallint not null default 1 check (reminder_lead_days between 0 and 14),
  notify_overdue boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.validate_profile_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_valid_timezone(new.timezone) then
    raise exception 'Invalid timezone: %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger profiles_validate_timezone
  before insert or update of timezone on public.profiles
  for each row execute function public.validate_profile_timezone();

-- Create a profile automatically when a user signs up. Name and timezone come
-- from the sign-up metadata (the browser's detected timezone).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  tz text := coalesce(new.raw_user_meta_data ->> 'timezone', 'UTC');
begin
  if not public.is_valid_timezone(tz) then
    tz := 'UTC';
  end if;
  insert into public.profiles (id, full_name, timezone)
  values (new.id, left(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 120), tz);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- captures: the original user submission, kept even if AI extraction fails
-- ---------------------------------------------------------------------------

create table public.captures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_type text not null check (source_type in ('text', 'image', 'voice')),
  raw_text text check (char_length(raw_text) <= 10000),
  storage_path text,
  mime_type text,
  content_hash text not null,
  extraction_status text not null default 'pending'
    check (extraction_status in ('pending', 'processing', 'completed', 'failed')),
  extraction_error text check (char_length(extraction_error) <= 500),
  actionable boolean,
  ai_summary text check (char_length(ai_summary) <= 500),
  ai_model text,
  prompt_version text,
  attempts smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint captures_has_content check (raw_text is not null or storage_path is not null),
  constraint captures_image_has_path check (source_type <> 'image' or storage_path is not null)
);

create index captures_user_created_idx on public.captures (user_id, created_at desc);
create index captures_user_hash_idx on public.captures (user_id, content_hash, created_at desc);

create trigger captures_updated_at
  before update on public.captures
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- tasks
-- ---------------------------------------------------------------------------

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  capture_id uuid references public.captures (id) on delete set null,
  -- Position of the task inside its capture's AI result. Together with
  -- capture_id it makes re-running extraction idempotent.
  extraction_index smallint,
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 2000),
  -- Deadline convention: due_date is the calendar day in the user's timezone;
  -- due_at is set only when a specific time is known.
  due_date date,
  due_at timestamptz,
  deadline_ambiguous boolean not null default false,
  deadline_note text check (char_length(deadline_note) <= 300),
  category text not null default 'Other' check (category in (
    'Academics', 'Work', 'Personal', 'Finance', 'Health & Fitness', 'Shopping', 'Social', 'Other'
  )),
  priority text not null default 'Medium' check (priority in ('High', 'Medium', 'Low')),
  -- Sortable form of priority (High first).
  priority_rank smallint generated always as (
    case priority when 'High' then 0 when 'Medium' then 1 else 2 end
  ) stored,
  amount numeric(14, 2) check (amount >= 0),
  currency text check (currency ~ '^[A-Z]{3}$'),
  confidence numeric(3, 2) check (confidence between 0 and 1),
  status text not null default 'pending' check (status in ('pending', 'approved', 'completed', 'rejected')),
  source_type text not null check (source_type in ('text', 'image', 'voice', 'manual')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  rejected_at timestamptz,
  completed_at timestamptz,
  constraint tasks_due_at_needs_date check (due_at is null or due_date is not null),
  constraint tasks_extraction_unique unique (capture_id, extraction_index)
);

create index tasks_user_status_due_idx on public.tasks (user_id, status, due_date);
create index tasks_user_updated_idx on public.tasks (user_id, updated_at desc);
create index tasks_capture_idx on public.tasks (capture_id);

-- Guards the task lifecycle at the database level, so the rules hold even for
-- requests that do not come through the LifeOS API:
--   * AI-extracted tasks always start as 'pending' (never auto-approved).
--   * Only valid status transitions are allowed.
--   * Lifecycle timestamps are maintained here, not trusted from clients.
create or replace function public.tasks_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.source_type <> 'manual' and new.status <> 'pending' then
      raise exception 'AI-extracted tasks must start as pending' using errcode = '23514';
    end if;
    if new.status not in ('pending', 'approved') then
      raise exception 'New tasks must be pending or approved' using errcode = '23514';
    end if;
    new.approved_at := case when new.status = 'approved' then now() end;
    new.completed_at := null;
    new.rejected_at := null;
    return new;
  end if;

  -- UPDATE
  if new.user_id <> old.user_id
     or new.capture_id is distinct from old.capture_id
     or new.extraction_index is distinct from old.extraction_index
     or new.source_type <> old.source_type
     or new.created_at <> old.created_at then
    raise exception 'Immutable task fields cannot be changed' using errcode = '23514';
  end if;

  if new.status <> old.status then
    if not (
      (old.status = 'pending' and new.status in ('approved', 'rejected')) or
      (old.status = 'approved' and new.status = 'completed') or
      (old.status = 'completed' and new.status = 'approved') or
      (old.status = 'rejected' and new.status = 'pending')
    ) then
      raise exception 'Invalid status transition: % -> %', old.status, new.status using errcode = '23514';
    end if;
  end if;

  new.approved_at := case
    when new.status = 'approved' and old.status = 'pending' then now()
    when new.status = 'pending' then null
    else old.approved_at
  end;
  new.completed_at := case
    when new.status = 'completed' and old.status <> 'completed' then now()
    when new.status = 'completed' then old.completed_at
    else null
  end;
  new.rejected_at := case
    when new.status = 'rejected' and old.status <> 'rejected' then now()
    when new.status = 'rejected' then old.rejected_at
    else null
  end;
  new.updated_at := now();
  return new;
end;
$$;

create trigger tasks_guard
  before insert or update on public.tasks
  for each row execute function public.tasks_guard();

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete cascade,
  title text not null check (char_length(title) <= 200),
  message text not null check (char_length(message) <= 1000),
  notification_type text not null
    check (notification_type in ('due_soon', 'due_today', 'overdue', 'summary', 'system')),
  is_read boolean not null default false,
  scheduled_at timestamptz not null default now(),
  -- Prevents the reminder job from creating the same reminder twice.
  dedupe_key text,
  created_at timestamptz not null default now(),
  constraint notifications_dedupe_unique unique (user_id, dedupe_key)
);

create index notifications_user_idx on public.notifications (user_id, is_read, scheduled_at desc);

-- ---------------------------------------------------------------------------
-- ai_requests: per-user log of AI calls, used for rate limiting
-- (no user content is stored here)
-- ---------------------------------------------------------------------------

create table public.ai_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('extract', 'search', 'summary')),
  created_at timestamptz not null default now()
);

create index ai_requests_user_created_idx on public.ai_requests (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.captures enable row level security;
alter table public.tasks enable row level security;
alter table public.notifications enable row level security;
alter table public.ai_requests enable row level security;

-- profiles: created by trigger; users read and update their own
create policy "profiles: read own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- captures
create policy "captures: read own" on public.captures
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "captures: insert own" on public.captures
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "captures: update own" on public.captures
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "captures: delete own" on public.captures
  for delete to authenticated using ((select auth.uid()) = user_id);

-- tasks
create policy "tasks: read own" on public.tasks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "tasks: insert own" on public.tasks
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and (capture_id is null or exists (
      select 1 from public.captures c where c.id = capture_id and c.user_id = (select auth.uid())
    ))
  );
create policy "tasks: update own" on public.tasks
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "tasks: delete own" on public.tasks
  for delete to authenticated using ((select auth.uid()) = user_id);

-- notifications (created by the user's own session or by the reminder job via service role)
create policy "notifications: read own" on public.notifications
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "notifications: insert own" on public.notifications
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "notifications: update own" on public.notifications
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "notifications: delete own" on public.notifications
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ai_requests: append-only log
create policy "ai_requests: read own" on public.ai_requests
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "ai_requests: insert own" on public.ai_requests
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- Anonymous visitors get nothing.
revoke all on public.profiles, public.captures, public.tasks, public.notifications, public.ai_requests from anon;

-- ---------------------------------------------------------------------------
-- Storage: private bucket for uploaded images, one folder per user
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'captures', 'captures', false, 8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

create policy "captures bucket: read own files" on storage.objects
  for select to authenticated
  using (bucket_id = 'captures' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "captures bucket: upload own files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'captures' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "captures bucket: delete own files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'captures' and (storage.foldername(name))[1] = (select auth.uid())::text);
