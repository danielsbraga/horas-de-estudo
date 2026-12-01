-- Study hours tracker: initial schema
-- Every row is owned by a user and protected by Row Level Security.

create type public.activity_type as enum ('estudo', 'revisao', 'questoes');

-- Subjects (matérias)
create table public.subjects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  created_at  timestamptz not null default now(),
  unique (user_id, name)
);

-- Sessions. The timer state lives here, not in the browser:
--   elapsed = accumulated_seconds + (now() - resumed_at) while running
--   resumed_at is null  -> paused
--   ended_at   is null  -> session still open
create table public.sessions (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users on delete cascade,
  subject_id          uuid references public.subjects on delete set null,
  type                public.activity_type not null,
  started_at          timestamptz not null default now(),
  resumed_at          timestamptz,
  ended_at            timestamptz,
  accumulated_seconds integer not null default 0 check (accumulated_seconds >= 0),
  questions_done      integer not null default 0 check (questions_done >= 0),
  questions_correct   integer not null default 0 check (questions_correct >= 0),
  check (questions_correct <= questions_done)
);

-- At most one open session per user
create unique index sessions_one_open_per_user on public.sessions (user_id) where ended_at is null;
create index sessions_user_started on public.sessions (user_id, started_at desc);

-- Row Level Security
alter table public.subjects enable row level security;
alter table public.sessions enable row level security;

create policy "own subjects" on public.subjects
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "own sessions" on public.sessions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Timer operations use the database clock so the browser clock never matters.
-- security invoker: RLS still applies to every statement below.

create or replace function public.server_now()
returns timestamptz language sql stable as $$ select now() $$;

create or replace function public.start_session(p_type public.activity_type, p_subject_id uuid)
returns public.sessions language sql security invoker as $$
  insert into public.sessions (type, subject_id, started_at, resumed_at)
  values (p_type, p_subject_id, now(), now())
  returning *;
$$;

create or replace function public.pause_session(p_id uuid)
returns public.sessions language sql security invoker as $$
  update public.sessions
     set accumulated_seconds = accumulated_seconds + floor(extract(epoch from now() - resumed_at))::int,
         resumed_at = null
   where id = p_id and ended_at is null and resumed_at is not null
  returning *;
$$;

create or replace function public.resume_session(p_id uuid)
returns public.sessions language sql security invoker as $$
  update public.sessions
     set resumed_at = now()
   where id = p_id and ended_at is null and resumed_at is null
  returning *;
$$;

create or replace function public.stop_session(p_id uuid)
returns public.sessions language sql security invoker as $$
  update public.sessions
     set accumulated_seconds = accumulated_seconds
           + coalesce(floor(extract(epoch from now() - resumed_at))::int, 0),
         resumed_at = null,
         ended_at = now()
   where id = p_id and ended_at is null
  returning *;
$$;

-- Daily aggregates for the dashboard (finished sessions only, Brazil local day).
create view public.daily_summary with (security_invoker = true) as
select
  s.user_id,
  (s.started_at at time zone 'America/Sao_Paulo')::date as day,
  s.type,
  s.subject_id,
  coalesce(sub.name, 'Sem matéria')                    as subject_name,
  count(*)::int                                         as session_count,
  sum(s.accumulated_seconds)::int                       as seconds,
  sum(s.questions_done)::int                            as questions_done,
  sum(s.questions_correct)::int                         as questions_correct
from public.sessions s
left join public.subjects sub on sub.id = s.subject_id
where s.ended_at is not null
group by 1, 2, 3, 4, 5;
