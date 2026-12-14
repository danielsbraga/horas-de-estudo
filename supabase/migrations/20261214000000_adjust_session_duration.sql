-- Correct the duration of a finished session, e.g. a stopwatch left running overnight.
-- Additive only: a new function, no table changes.
-- It can only LOWER accumulated_seconds, so a correction never inflates recorded time,
-- and it never touches an open session (the timer RPCs own those).

create function public.adjust_session_duration(p_id uuid, p_seconds integer)
returns public.sessions language plpgsql security invoker set search_path = '' as $$
declare
  result public.sessions;
begin
  if p_seconds is null or p_seconds < 60 then
    raise exception 'Duration must be at least 1 minute';
  end if;

  -- Marks this transaction as an official session RPC (checked by guard_session_timing)
  perform pg_catalog.set_config('app.session_rpc', 'on', true);

  update public.sessions
     set accumulated_seconds = p_seconds
   where id = p_id
     and ended_at is not null
     and p_seconds <= accumulated_seconds
  returning * into result;

  if result.id is null then
    raise exception 'Session not found, still open, or new duration is longer than recorded';
  end if;

  return result;
end;
$$;
