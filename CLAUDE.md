# CLAUDE.md

Personal study-hours tracker: log time spent on **estudo** (study), **revisão** (review) and **questões** (practice questions), then see totals and trends. Single user, Brazilian Portuguese UI, free-tier hosting.

## Stack

- **Next.js 15** (App Router, TypeScript strict, Tailwind CSS v4) on **Vercel** (Hobby plan, functions in `gru1` / São Paulo)
- **Supabase** (Postgres + Auth) in `sa-east-1` / São Paulo
- Pushes to `main` deploy to production automatically; any other branch gets a Vercel preview URL

## Commands

```bash
npm run dev         # local app on http://localhost:3000 (needs .env.local, see .env.example)
npm run typecheck   # tsc --noEmit
npm run build       # production build; must pass before any push
npx supabase start  # local Postgres + Auth in Docker, for testing migrations
```

## Where things live

```
supabase/migrations/   versioned schema; one new file per change, applied in filename order
src/app/               routes: / (timer), /estatisticas, /anotacoes, /registrar, /conta, /login, /auth/callback, /api/keepalive
src/components/        Timer, TimerBar, TodaySessions, ManualEntryForm, NotesBoard, SubjectPicker, NumberField, DurationAdjuster, Nav
src/lib/               supabase clients, types, format (dates/durations), session (elapsed math), sound, stats
src/middleware.ts      auth gate and session refresh
```

## Architecture invariants

Do not break these without an explicit decision from the user.

- **Timer state lives in the database, never only in the browser.** A session stores `started_at`, `resumed_at` (null = paused), `accumulated_seconds`, `ended_at` (null = open) and an optional `target_seconds` (countdown). Elapsed time = `accumulated_seconds + (now - resumed_at)`. Closing the tab or switching devices must never lose time.
- **The database clock is the source of truth.** Start, pause, resume and stop go through the `start_session`, `pause_session`, `resume_session` and `stop_session` RPCs, which use `now()`. The client only aligns its display with `server_now()`.
- **The database enforces it.** The `sessions_guard_timing` trigger rejects, for `anon`/`authenticated`, any direct INSERT into `sessions` and any direct UPDATE of `started_at`, `resumed_at`, `ended_at`, `accumulated_seconds`, `target_seconds`, `is_manual` or `user_id`, and locks `type`/`subject_id` while a session is open. Only the session RPCs pass: each one starts with `set_config('app.session_rpc', 'on', true)`. A new RPC that writes these columns must do the same. Direct updates of `questions_done`/`questions_correct` and DELETE stay allowed.
- **At most one open session per user** (partial unique index). Stopwatch and countdown are two views of the same session, not two sessions. Mode, type, subject and duration are locked while a session is open.
- **A countdown never records more than its target**: pause and stop cap `accumulated_seconds` at `target_seconds`.
- **Manual entries** go through `log_manual_session` (validates duration and rejects sessions ending in the future) and are flagged `is_manual`.
- **Duration corrections** go through `adjust_session_duration`: finished sessions only, and the new duration can only be lower than the recorded one (never inflates time). A stopwatch running 3h or more (`LONG_SESSION_SECONDS` in `lib/session.ts`) shows a warning and asks to review the duration on stop.
- **Every table has RLS** with `user_id = auth.uid()` and `user_id default auth.uid()`. Functions are `security invoker` with `set search_path = ''` and fully qualified names. Views use `security_invoker = true`.
- **Days are Brazil local days** (`America/Sao_Paulo`). `daily_summary` aggregates finished sessions per day, type and subject; stats read from it.
- **`TimerBar` lives in the root layout**, so every page shows the open session except the timer page itself. New pages get it automatically; do not add it per page. Pages to hide it on are listed in `HIDDEN_ON` in `TimerBar.tsx`.
- **Reuse the shared pieces**: `SubjectPicker` for any subject choice (includes "+ Nova matéria"), `NumberField` for typed numbers (commits on blur/Enter so partial input never clamps or writes), `lib/sound.ts` for the alarm, `ACTIVITIES` in `lib/types.ts` for activity labels and colors.

## Database changes

- **Never edit a migration that was already applied.** Create a new file in `supabase/migrations/` (`npx supabase migration new <name>`).
- **Additive by default**: add columns with defaults, new tables, new functions. Anything destructive (drop, rename, delete, type change) needs the user's explicit approval first.
- **Before applying to production**: test the migration locally (`npx supabase start`), take a backup of the affected tables into a private `backup_<date>` schema, and confirm there is no open session if the change touches session RPCs.
- **After applying**: compare row counts with the backup and run the Supabase security and performance advisors; fix new findings.
- **Order**: apply the migration first, then deploy the code that uses it. The currently deployed code must keep working against the new schema.

## Workflow for changes

1. Create a branch per change (`feat/...`, `fix/...`, `docs/...`).
2. Implement, then run `npm run typecheck` and `npm run build`.
3. Check the UI yourself: run the app and take screenshots at desktop width and at 390px (phone) for every screen you changed.
4. Push the branch and share the Vercel preview URL with the user.
5. Merge to `main` only after the user approves. Never push straight to `main` without the user's OK.

Preview deployments use the **production database**. UI-only changes are safe to try there; anything that writes new kinds of data must be tested locally first.

## Prototyping new features

The running app replaces mockups. When the user wants to see a new feature before it is built:

- Build it as a route under `/prototipo/<name>` on a branch, using the real components and styles with **fake in-memory data**. Prototypes never read from or write to the database.
- To compare options, render variants on the same route (`?v=1`, `?v=2`).
- Show the user screenshots and the preview URL. Once approved, turn the prototype into the real implementation and delete the prototype route.

## Conventions

- **Code comments in English only**, even though the UI and the conversation are in Portuguese. UI copy is Brazilian Portuguese.
- Touch targets at least 44px; every input has a `<label>`; icon-only buttons have `aria-label`; confirmations are inline in the page, never `window.confirm`.
- Prefer server components for data loading and client components only where there is interaction.
- Keep the design consistent: tokens in `src/app/globals.css` (`ink`, `muted`, `line`, `ground`, `chip`), one color per activity from `ACTIVITIES`.

## Security and privacy

- **This repository is public.** Never commit secrets, Supabase project refs, emails, personal data or the user's study records. Local values go in `.env.local` (gitignored).
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are public by design; data is protected by RLS. `CRON_SECRET` exists only in Vercel.
- Login is email + password. The magic link is only for first access and password recovery, because Supabase's built-in email service sends just a few emails per hour.
- Sign-ups should stay disabled in Supabase Auth: the app has a single user.

## Operations

- A daily Vercel cron calls `/api/keepalive` so the free Supabase project is not paused for inactivity.
- Supabase Auth redirect URLs must include `/auth/callback` on the production domain and on `localhost:3000`.

## Working with the user

- Ask when something is genuinely unclear instead of assuming.
- Give a clear recommendation with the structural reasoning behind it, not a list of options without a verdict.
- Before any action that changes production (migration, merge to `main`, Vercel or Supabase settings), say what will change and wait for approval.
