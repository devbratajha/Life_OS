-- Hardening after review:
-- 1. Deleting a capture (or a user) must be able to detach its tasks: Postgres
--    implements ON DELETE SET NULL as an UPDATE, which the guard used to block.
-- 2. Atomic per-user quota (AI calls and uploads) so parallel requests can't
--    bypass the limit.
-- 3. Explicit grants for hosted projects that don't auto-expose new tables.

-- ---------------------------------------------------------------------------
-- 1. tasks_guard: allow capture_id -> NULL (capture deleted), nothing else
-- ---------------------------------------------------------------------------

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

  -- UPDATE. The only allowed change to the capture link is detaching it
  -- (ON DELETE SET NULL when the source capture is deleted).
  if new.capture_id is null and old.capture_id is not null then
    new.extraction_index := null;
  elsif new.capture_id is distinct from old.capture_id
     or new.extraction_index is distinct from old.extraction_index then
    raise exception 'Immutable task fields cannot be changed' using errcode = '23514';
  end if;

  if new.user_id <> old.user_id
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

-- ---------------------------------------------------------------------------
-- 2. Atomic quota
-- ---------------------------------------------------------------------------

alter table public.ai_requests drop constraint if exists ai_requests_kind_check;
alter table public.ai_requests
  add constraint ai_requests_kind_check check (kind in ('extract', 'search', 'summary', 'capture'));

-- Returns 'ok' (and records the request), 'minute' or 'day' (limit reached).
-- A per-user advisory lock serialises concurrent calls, so N parallel
-- requests can't all pass the count check.
create or replace function public.consume_quota(p_kind text, p_per_minute int, p_per_day int)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  minute_count int;
  day_count int;
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('quota:' || uid::text || ':' || p_kind));

  select count(*) filter (where created_at > now() - interval '1 minute'),
         count(*)
    into minute_count, day_count
    from public.ai_requests
   where user_id = uid and kind = p_kind and created_at > now() - interval '1 day';

  if minute_count >= p_per_minute then return 'minute'; end if;
  if day_count >= p_per_day then return 'day'; end if;

  insert into public.ai_requests (user_id, kind) values (uid, p_kind);
  return 'ok';
end;
$$;

revoke all on function public.consume_quota(text, int, int) from public, anon;
grant execute on function public.consume_quota(text, int, int) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Explicit grants (RLS still decides which rows are visible)
-- ---------------------------------------------------------------------------

grant usage on schema public to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.captures to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.notifications to authenticated;
grant select, insert on public.ai_requests to authenticated;
grant usage, select on sequence public.ai_requests_id_seq to authenticated;
