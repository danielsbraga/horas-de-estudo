-- Pin search_path on every function (Supabase security advisor 0011)
alter function public.server_now() set search_path = '';
alter function public.start_session(public.activity_type, uuid) set search_path = '';
alter function public.pause_session(uuid) set search_path = '';
alter function public.resume_session(uuid) set search_path = '';
alter function public.stop_session(uuid) set search_path = '';

-- Cover the subject foreign key (performance advisor 0001)
create index sessions_subject_id on public.sessions (subject_id);
