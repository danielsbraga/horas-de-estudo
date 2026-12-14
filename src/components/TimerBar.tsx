'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { activity, type Session } from '@/lib/types'
import { formatClock } from '@/lib/format'
import { elapsedSeconds, isLongStopwatch, remainingSeconds } from '@/lib/session'
import { chimeOnce } from '@/lib/sound'

type OpenSession = Session & { subjects: { name: string } | null }

// Pages that show their own timer, or no app chrome at all
const HIDDEN_ON = ['/', '/login']

// Shown on every page except the timer itself while a session is open.
// Lives in the root layout, so new pages get it automatically.
export function TimerBar() {
  const supabase = useMemo(() => createClient(), [])
  const pathname = usePathname()
  const [session, setSession] = useState<OpenSession | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [clockOffset, setClockOffset] = useState(0)
  const [busy, setBusy] = useState(false)
  const hidden = HIDDEN_ON.includes(pathname) || pathname.startsWith('/auth')
  // Counts pause/resume clicks: a read that overlaps one may return the state from before it
  const writeSeq = useRef(0)

  const load = useCallback(async () => {
    const seq = writeSeq.current
    const { data } = await supabase.from('sessions').select('*, subjects(name)').is('ended_at', null).maybeSingle()
    if (writeSeq.current !== seq) return
    setSession((data as OpenSession | null) ?? null)
  }, [supabase])

  // Refresh on every navigation and when the tab regains focus (another device may have changed it)
  useEffect(() => {
    if (hidden) return
    void load()
    const onFocus = () => {
      if (document.visibilityState === 'visible') void load()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [hidden, pathname, load])

  useEffect(() => {
    const sentAt = Date.now()
    supabase.rpc('server_now').then(({ data }) => {
      if (!data) return
      setClockOffset(new Date(data as string).getTime() + (Date.now() - sentAt) / 2 - Date.now())
    })
  }, [supabase])

  useEffect(() => {
    if (!session) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [session])

  const serverNow = now + clockOffset
  const remaining = session ? remainingSeconds(session, serverNow) : null
  const timeUp = remaining === 0

  // The timer page closes the session; here we only ring the alarm once
  useEffect(() => {
    if (session && timeUp) chimeOnce(session.id)
  }, [session, timeUp])

  if (hidden || !session) return null

  const running = Boolean(session.resumed_at)
  const shown = remaining ?? elapsedSeconds(session, serverNow)
  const label = `${activity(session.type).label} · ${session.subjects?.name ?? 'Sem matéria'}`
  const longRunning = isLongStopwatch(session, shown)

  async function toggle() {
    if (!session) return
    setBusy(true)
    writeSeq.current++
    const { data } = await supabase.rpc(running ? 'pause_session' : 'resume_session', { p_id: session.id })
    setBusy(false)
    // No row matched (changed elsewhere): the API returns an all-null object, so re-read instead
    if ((data as Session | null)?.id) {
      setSession({ ...(data as Session), subjects: session.subjects })
    } else {
      void load()
    }
  }

  const tone = timeUp || longRunning
    ? 'border-[#F3D9B5] bg-[#FFF4E5]'
    : running
      ? 'border-[#D9E0FA] bg-[#EEF1FD]'
      : 'border-line bg-chip'

  return (
    <div role="region" aria-label="Sessão em andamento" className={`border-b ${tone}`}>
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2.5 px-6 py-2.5">
        <span className={`h-2.5 w-2.5 rounded-full ${running && !timeUp ? 'bg-[#2F5BEA]' : 'bg-[#9AA0A6]'}`} />
        <span className="text-sm font-semibold">{label}</span>
        <span className="font-mono text-lg font-semibold tabular-nums">{formatClock(shown)}</span>
        <span className="text-[13px] text-muted">
          {timeUp
            ? 'tempo esgotado'
            : longRunning
              ? 'ligado há muito tempo · ainda está estudando?'
              : `${remaining !== null ? 'restante · ' : ''}${running ? 'em andamento' : 'pausado'}`}
        </span>
        <div className="ml-auto flex gap-2">
          {!timeUp && (
            <button
              onClick={toggle}
              disabled={busy}
              className="min-h-10 rounded-[9px] bg-[#2F5BEA] px-3.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {running ? 'Pausar' : 'Retomar'}
            </button>
          )}
          <Link
            href="/"
            className="flex min-h-10 items-center rounded-[9px] border border-[#C5D0F5] bg-white px-3.5 text-sm font-semibold text-[#1E3FB0]"
          >
            {timeUp ? 'Finalizar no cronômetro' : 'Abrir cronômetro'}
          </Link>
        </div>
      </div>
    </div>
  )
}
