-- Make the database enforce "timer columns change only through the session RPCs".
-- RLS lets a user write any column of their own rows; this trigger narrows that:
--   * INSERT into sessions only from start_session / log_manual_session
--   * UPDATE of started_at, resumed_at, ended_at, accumulated_seconds, target_seconds,
--     is_manual or user_id only from the session RPCs
--   * type and subject_id are locked while a session is open
--   * questions_done / questions_correct and DELETE stay open to the app, as today
-- The RPCs mark their transaction with a local setting that clients cannot set
-- through the API. Roles other than anon/authenticated (dashboard, service role,
-- foreign key actions) are not checked, so maintenance keeps working.
-- Additive: one new trigger; the RPCs keep their signatures and behavior.

create function public.guard_session_timing()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if coalesce(pg_catalog.current_setting('app.session_rpc', true), '') = 'on' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    raise exception 'Sessions are created only through start_session or log_manual_session';
  end if;

  if new.started_at is distinct from old.started_at
     or new.resumed_at is distinct from old.resumed_at
     or new.ended_at is distinct from old.ended_at
     or new.accumulated_seconds is distinct from old.accumulated_seconds
     or new.target_seconds is distinct from old.target_seconds
     or new.is_manual is distinct from old.is_manual
     or new.user_id is distinct from old.user_id then
    raise exception 'Session timing changes only through the session RPCs';
  end if;

  if old.ended_at is null
     and (new.type is distinct from old.type or new.subject_id is distinct from old.subject_id) then
    raise exception 'Type and subject are locked while a session is open';
  end if;

  return new;
end;
$$;

create trigger sessions_guard_timing
  before insert or update on public.sessions
  for each row execute function public.guard_session_timing();

-- The RPCs below are the same as before plus one line that marks the transaction.

create or replace function public.start_session(
  p_type public.activity_type,
  p_subject_id uuid,
  p_target_seconds integer default null
)
returns public.sessions language sql security invoker set search_path = '' as $$
  select pg_catalog.set_config('app.session_rpc', 'on', true);
  insert into public.sessions (type, subject_id, started_at, resumed_at, target_seconds)
  values (p_type, p_subject_id, now(), now(), p_target_seconds)
  returning *;
$$;

create or replace function public.pause_session(p_id uuid)
returns public.sessions language sql security invoker set search_path = '' as $$
  select pg_catalog.set_config('app.session_rpc', 'on', true);
  update public.sessions
     set accumulated_seconds = least(
           accumulated_seconds + floor(extract(epoch from now() - resumed_at))::int,
           coalesce(target_seconds, 2147483647)),
         resumed_at = null
   where id = p_id and ended_at is null and resumed_at is not null
  returning *;
$$;

create or replace function public.resume_session(p_id uuid)
returns public.sessions language sql security invoker set search_path = '' as $$
  select pg_catalog.set_config('app.session_rpc', 'on', true);
  update public.sessions
     set resumed_at = now()
   where id = p_id and ended_at is null and resumed_at is null
  returning *;
$$;

create or replace function public.stop_session(p_id uuid)
returns public.sessions language sql security invoker set search_path = '' as $$
  select pg_catalog.set_config('app.session_rpc', 'on', true);
  update public.sessions
     set accumulated_seconds = least(
           accumulated_seconds + coalesce(floor(extract(epoch from now() - resumed_at))::int, 0),
           coalesce(target_seconds, 2147483647)),
         resumed_at = null,
         ended_at = now()
   where id = p_id and ended_at is null
  returning *;
$$;

create or replace function public.log_manual_session(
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

  perform pg_catalog.set_config('app.session_rpc', 'on', true);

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
