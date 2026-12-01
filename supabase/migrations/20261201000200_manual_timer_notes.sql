-- Manual entries, countdown timer target and study notes.
-- Additive only: existing rows keep their values (is_manual = false, no target).

alter table public.sessions
  add column is_manual boolean not null default false,
  add column target_seconds integer check (target_seconds is null or target_seconds between 60 and 86400);

-- A manual entry is always a finished session
alter table public.sessions
  add constraint sessions_manual_is_closed check (not is_manual or ended_at is not null);

-- start_session gains an optional countdown target (null = stopwatch)
drop function public.start_session(public.activity_type, uuid);

create function public.start_session(
  p_type public.activity_type,
  p_subject_id uuid,
  p_target_seconds integer default null
)
returns public.sessions language sql security invoker set search_path = '' as $$
  insert into public.sessions (type, subject_id, started_at, resumed_at, target_seconds)
  values (p_type, p_subject_id, now(), now(), p_target_seconds)
  returning *;
$$;

-- A countdown session never records more than its target, even if it is stopped late
create or replace function public.pause_session(p_id uuid)
returns public.sessions language sql security invoker set search_path = '' as $$
  update public.sessions
     set accumulated_seconds = least(
           accumulated_seconds + floor(extract(epoch from now() - resumed_at))::int,
           coalesce(target_seconds, 2147483647)),
         resumed_at = null
   where id = p_id and ended_at is null and resumed_at is not null
  returning *;
$$;

create or replace function public.stop_session(p_id uuid)
returns public.sessions language sql security invoker set search_path = '' as $$
  update public.sessions
     set accumulated_seconds = least(
           accumulated_seconds + coalesce(floor(extract(epoch from now() - resumed_at))::int, 0),
           coalesce(target_seconds, 2147483647)),
         resumed_at = null,
         ended_at = now()
   where id = p_id and ended_at is null
  returning *;
$$;

-- Log a session that was not timed in the app
create function public.log_manual_session(
  p_type public.activity_type,
  p_subject_id uuid,
  p_started_at timestamptz,
  p_seconds integer,
  p_questions_done integer default 0,
  p_questions_correct integer default 0
)
returns public.sessions language plpgsql security invoker set search_path = '' as $$
declare
  result public.sessions;
begin
  if p_seconds is null or p_seconds < 60 or p_seconds > 86400 then
    raise exception 'Duration must be between 1 minute and 24 hours';
  end if;
  if p_started_at + make_interval(secs => p_seconds) > now() + interval '1 minute' then
    raise exception 'A manual session cannot end in the future';
  end if;

  insert into public.sessions (
    type, subject_id, started_at, ended_at, accumulated_seconds,
    questions_done, questions_correct, is_manual
  )
  values (
    p_type, p_subject_id, p_started_at, p_started_at + make_interval(secs => p_seconds), p_seconds,
    coalesce(p_questions_done, 0), coalesce(p_questions_correct, 0), true
  )
  returning * into result;

  return result;
end;
$$;

-- Study notes
create table public.notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  subject_id  uuid references public.subjects on delete set null,
  body        text not null check (char_length(body) between 1 and 5000),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);

create index notes_user_created on public.notes (user_id, created_at desc);
create index notes_subject_id on public.notes (subject_id);

alter table public.notes enable row level security;

create policy "own notes" on public.notes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
