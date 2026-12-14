'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ACTIVITIES, activity, type ActivityType, type Session, type Subject } from '@/lib/types'
import { formatClock, formatDuration } from '@/lib/format'
import { elapsedSeconds, isLongStopwatch, remainingSeconds } from '@/lib/session'
import { chimeOnce, playChime, setSoundEnabled, soundEnabled, unlockAudio } from '@/lib/sound'
import { DurationAdjuster } from './DurationAdjuster'
import { NumberField } from './NumberField'
import { SubjectPicker } from './SubjectPicker'

type ClockMode = 'cronometro' | 'temporizador'

const PRESETS = [25, 30, 50, 60]
const TARGET_KEY = 'hde:target-min'
const MODE_KEY = 'hde:clock-mode'

type Props = {
  subjects: Subject[]
  initialActive: Session | null
}

export function Timer({ subjects: initialSubjects, initialActive }: Props) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()

  const [subjects, setSubjects] = useState(initialSubjects)
  const [active, setActive] = useState<Session | null>(initialActive)
  const [type, setType] = useState<ActivityType>(initialActive?.type ?? 'estudo')
  const [subjectId, setSubjectId] = useState(initialActive?.subject_id ?? initialSubjects[0]?.id ?? '')
  const [clock, setClock] = useState<ClockMode>(initialActive?.target_seconds ? 'temporizador' : 'cronometro')
  const [targetMin, setTargetMin] = useState(initialActive?.target_seconds ? initialActive.target_seconds / 60 : 30)
  const [sound, setSound] = useState(true)
  const [now, setNow] = useState(() => Date.now())
  const [clockOffset, setClockOffset] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [doneMessage, setDoneMessage] = useState<string | null>(null)
  const [closing, setClosing] = useState<Session | null>(null)
  const [reviewing, setReviewing] = useState<Session | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const finishing = useRef(false)
  // Latest values for the focus handler, which is registered once
  const activeRef = useRef(active)
  const busyRef = useRef(busy)
  const panelOpenRef = useRef(false)
  activeRef.current = active
  busyRef.current = busy
  panelOpenRef.current = Boolean(closing) || Boolean(reviewing)
  // Local writes in flight and a counter of writes started. A database read that overlaps
  // a local write may return the state from before it (e.g. still running after "stop"),
  // so syncOpenSession drops such reads instead of applying them.
  const writes = useRef({ seq: 0, pending: 0 })
  const beginWrite = () => {
    writes.current.seq++
    writes.current.pending++
  }
  const endWrite = () => {
    writes.current.pending--
  }

  // Restore local preferences (not stored in the database)
  useEffect(() => {
    setSound(soundEnabled())
    if (initialActive) return
    try {
      const savedMode = localStorage.getItem(MODE_KEY)
      if (savedMode === 'cronometro' || savedMode === 'temporizador') setClock(savedMode)
      const savedTarget = parseInt(localStorage.getItem(TARGET_KEY) ?? '', 10)
      if (savedTarget >= 1 && savedTarget <= 600) setTargetMin(savedTarget)
    } catch {
      // Storage unavailable: keep defaults
    }
  }, [initialActive])

  // Align the display with the database clock, which is the source of truth
  const alignClock = useCallback(() => {
    const sentAt = Date.now()
    supabase.rpc('server_now').then(({ data }) => {
      if (!data) return
      const roundTrip = Date.now() - sentAt
      setClockOffset(new Date(data as string).getTime() + roundTrip / 2 - Date.now())
    })
  }, [supabase])

  useEffect(() => alignClock(), [alignClock])

  // Replace the local session with the one in the database (another tab or device may
  // have started, paused, resumed or stopped it). Shows `message` when something changed.
  const syncOpenSession = useCallback(
    async (message: string | null) => {
      if (writes.current.pending > 0) return
      const seq = writes.current.seq
      const { data, error } = await supabase.from('sessions').select('*').is('ended_at', null).maybeSingle()
      if (error) return
      // A local write started while this read was in flight: its result may be outdated
      if (writes.current.seq !== seq || writes.current.pending > 0) return
      const open = (data as Session | null) ?? null
      const before = activeRef.current
      const changed =
        (before?.id ?? null) !== (open?.id ?? null) ||
        before?.resumed_at !== open?.resumed_at ||
        before?.accumulated_seconds !== open?.accumulated_seconds
      if (!changed && !message) return
      setActive(open)
      setConfirmDiscard(false)
      if (open) {
        setType(open.type)
        setSubjectId(open.subject_id ?? '')
        setClock(open.target_seconds ? 'temporizador' : 'cronometro')
        if (open.target_seconds) setTargetMin(open.target_seconds / 60)
      }
      setNotice(message ?? 'A sessão foi alterada em outra aba ou aparelho. A tela foi atualizada.')
      // Today's list changes only when a session started or ended elsewhere; refreshing
      // otherwise would also reset the tab title while paused
      if ((before?.id ?? null) !== (open?.id ?? null)) router.refresh()
    },
    [supabase, router],
  )

  // Coming back to the tab: re-read the session and the clock
  useEffect(() => {
    function onReturn() {
      if (document.visibilityState !== 'visible') return
      if (busyRef.current || finishing.current || panelOpenRef.current) return
      alignClock()
      void syncOpenSession(null)
    }
    window.addEventListener('focus', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      window.removeEventListener('focus', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [alignClock, syncOpenSession])

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [])

  const serverNow = now + clockOffset
  const isTimer = active ? Boolean(active.target_seconds) : clock === 'temporizador'
  const running = Boolean(active?.resumed_at)
  const elapsed = active ? elapsedSeconds(active, serverNow) : 0
  const remaining = active ? remainingSeconds(active, serverNow) : null
  const shownSeconds = isTimer ? (remaining ?? targetMin * 60) : elapsed
  const currentType = active?.type ?? type
  const current = activity(currentType)
  const locked = Boolean(active) || Boolean(closing) || Boolean(reviewing)
  const longRunning = active ? isLongStopwatch(active, elapsed) : false

  useEffect(() => {
    document.title = active ? `${formatClock(shownSeconds)} · ${current.label}` : 'Horas de Estudo'
  }, [active, shownSeconds, current.label])

  async function rpc(fn: string, args: Record<string, unknown>) {
    setBusy(true)
    setError(null)
    setNotice(null)
    beginWrite()
    const { data, error } = await supabase.rpc(fn, args).then(
      (result) => result,
      (thrown: unknown) => ({ data: null, error: { code: '', message: String(thrown) } }),
    )
    endWrite()
    setBusy(false)
    if (error) {
      if (error.code === '23505') {
        // Unique open-session index: a session is already running elsewhere
        await syncOpenSession('Já existe uma sessão em andamento, iniciada em outra aba ou aparelho. A tela foi atualizada.')
      } else {
        setError(error.message)
      }
      return null
    }
    // No row matched (already paused, resumed or stopped elsewhere): the API returns
    // an object with every field null instead of null
    const session = data as Session | null
    if (!session?.id) {
      await syncOpenSession('Esta sessão já tinha sido alterada em outra aba ou aparelho. A tela foi atualizada.')
      return null
    }
    return session
  }

  const finish = useCallback(
    async (session: Session, reachedTarget: boolean) => {
      const stopped = await rpc('stop_session', { p_id: session.id })
      finishing.current = false
      if (!stopped) return
      setActive(null)
      setConfirmDiscard(false)
      // A long stopwatch was probably forgotten: confirm the duration before anything else
      if (isLongStopwatch(stopped, stopped.accumulated_seconds)) {
        setReviewing(stopped)
      } else if (stopped.type === 'questoes') {
        setClosing(stopped)
      } else if (reachedTarget) {
        setDoneMessage(`Tempo esgotado. A sessão de ${formatDuration(stopped.accumulated_seconds)} foi salva.`)
      }
      router.refresh()
    },
    // rpc only closes over stable values
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [router],
  )

  // Countdown reached zero (also covers coming back to the page after it ended)
  useEffect(() => {
    if (!active || remaining !== 0 || finishing.current) return
    finishing.current = true
    chimeOnce(active.id)
    void finish(active, true)
  }, [active, remaining, finish])

  function finishReview(session: Session) {
    setReviewing(null)
    if (session.type === 'questoes') {
      setClosing(session)
    } else {
      router.refresh()
    }
  }

  async function start() {
    if (isTimer && sound) unlockAudio()
    setDoneMessage(null)
    const session = await rpc('start_session', {
      p_type: type,
      p_subject_id: subjectId || null,
      p_target_seconds: isTimer ? targetMin * 60 : null,
    })
    if (session) setActive(session)
  }

  async function togglePause() {
    if (!active) return
    if (!running && isTimer && sound) unlockAudio()
    const session = await rpc(running ? 'pause_session' : 'resume_session', { p_id: active.id })
    if (session) setActive(session)
  }

  async function discard() {
    if (!active) return
    setBusy(true)
    beginWrite()
    // Only an open session can be discarded: if another device already stopped and
    // saved it, deleting by id alone would erase the saved session
    const { data, error } = await supabase
      .from('sessions')
      .delete()
      .eq('id', active.id)
      .is('ended_at', null)
      .select('id')
    endWrite()
    setBusy(false)
    if (error) return setError(error.message)
    if (!data || data.length === 0) {
      return syncOpenSession('Esta sessão já tinha sido encerrada em outra aba ou aparelho e foi mantida.')
    }
    setActive(null)
    setConfirmDiscard(false)
  }

  async function setQuestions(target: Session, done: number, correct: number, apply: (s: Session) => void) {
    const d = Math.max(0, done)
    const c = Math.min(Math.max(0, correct), d)
    apply({ ...target, questions_done: d, questions_correct: c })
    beginWrite()
    const { error } = await supabase.from('sessions').update({ questions_done: d, questions_correct: c }).eq('id', target.id)
    endWrite()
    if (error) {
      apply(target)
      setError(error.message)
    }
  }

  async function closeQuestions() {
    if (!closing) return
    const { error } = await supabase
      .from('sessions')
      .update({ questions_done: closing.questions_done, questions_correct: closing.questions_correct })
      .eq('id', closing.id)
    if (error) return setError(error.message)
    setClosing(null)
    router.refresh()
  }

  function chooseClock(mode: ClockMode) {
    if (locked) return
    setClock(mode)
    try {
      localStorage.setItem(MODE_KEY, mode)
    } catch {}
  }

  function chooseTarget(minutes: number) {
    if (locked) return
    setTargetMin(minutes)
    try {
      localStorage.setItem(TARGET_KEY, String(minutes))
    } catch {}
  }

  function toggleSound(on: boolean) {
    setSound(on)
    setSoundEnabled(on)
  }

  const statusLabel = `${current.label}${isTimer ? ' · restante' : ''}${active && !running ? ' · pausado' : ''}`
  const progress = isTimer && active?.target_seconds ? Math.round((elapsed / active.target_seconds) * 100) : 0
  const disabledTab = 'disabled:cursor-not-allowed disabled:opacity-45'

  return (
    <section className="flex flex-col items-center gap-6 rounded-[20px] border border-line bg-white px-6 pt-8 pb-10">
      <div className="flex w-full flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Modo" className="flex gap-0.5 rounded-[10px] border border-line p-[3px]">
          {(
            [
              ['cronometro', 'Cronômetro'],
              ['temporizador', 'Temporizador'],
            ] as const
          ).map(([id, label]) => {
            const selected = (isTimer ? 'temporizador' : 'cronometro') === id
            return (
              <button
                key={id}
                role="tab"
                aria-selected={selected}
                disabled={locked && !selected}
                onClick={() => chooseClock(id)}
                className={`flex min-h-10 items-center gap-1.5 rounded-[7px] px-3.5 text-sm font-semibold ${disabledTab} ${
                  selected ? 'bg-ink text-white' : 'text-muted'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>
        {locked && <span className="text-[13px] text-muted">Pare a sessão atual para trocar o modo.</span>}
        <Link
          href="/registrar"
          className="flex min-h-11 items-center gap-2 rounded-[10px] border border-[#DADAD6] px-4 text-sm font-semibold"
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Registrar tempo manualmente
        </Link>
      </div>

      <div role="tablist" aria-label="Tipo de atividade" className="flex flex-wrap justify-center gap-1 rounded-xl bg-chip p-1">
        {ACTIVITIES.map((a) => {
          const selected = a.id === currentType
          return (
            <button
              key={a.id}
              role="tab"
              aria-selected={selected}
              disabled={locked && !selected}
              onClick={() => !locked && setType(a.id)}
              className={`flex min-h-11 items-center gap-2 rounded-[9px] px-5 text-[15px] font-semibold ${disabledTab} ${
                selected ? 'bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,0.08)]' : 'text-muted'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: a.color }} />
              {a.label}
            </button>
          )
        })}
      </div>

      <div className="flex w-full max-w-sm flex-col gap-1.5">
        <label htmlFor="materia" className="text-[13px] font-medium text-muted">
          Matéria
        </label>
        <SubjectPicker
          id="materia"
          subjects={subjects}
          value={subjectId}
          disabled={locked}
          onChange={setSubjectId}
          onCreated={(s) => setSubjects((prev) => [...prev, s].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')))}
        />
      </div>

      {isTimer && !locked && (
        <div className="flex w-full flex-col items-center gap-3.5">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {PRESETS.map((m) => (
              <button
                key={m}
                onClick={() => chooseTarget(m)}
                className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${
                  m === targetMin ? 'border-ink bg-ink text-white' : 'border-[#DADAD6] bg-white'
                }`}
              >
                {m} min
              </button>
            ))}
            <label className="flex items-center gap-2 text-sm text-muted">
              ou
              <NumberField
                id="target-min"
                aria-label="Duração em minutos"
                value={targetMin}
                min={1}
                max={600}
                onCommit={chooseTarget}
                className="h-11 w-[72px] rounded-[10px] border border-[#DADAD6] px-2.5 text-[15px] text-ink"
              />
              min
            </label>
          </div>
        </div>
      )}

      {isTimer && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input
              type="checkbox"
              checked={sound}
              onChange={(e) => toggleSound(e.target.checked)}
              className="h-[18px] w-[18px] accent-ink"
            />
            Tocar som de relógio ao terminar
          </label>
          <button onClick={playChime} className="flex min-h-11 items-center gap-1.5 px-3 text-sm font-semibold text-[#2F5BEA]">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5 6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
            </svg>
            Testar som
          </button>
        </div>
      )}

      <div className="flex w-full flex-col items-center gap-2">
        <span className="text-[13px] font-semibold tracking-[0.08em] uppercase" style={{ color: current.color }}>
          {statusLabel}
        </span>
        <div
          className="font-mono text-6xl font-semibold tracking-tight tabular-nums sm:text-8xl"
          style={{ opacity: active && !running ? 0.45 : 1 }}
        >
          {formatClock(shownSeconds)}
        </div>
        {isTimer && (
          <div className="h-1.5 w-full max-w-[420px] rounded bg-chip">
            <div className="h-1.5 rounded" style={{ width: `${progress}%`, background: current.color }} />
          </div>
        )}
      </div>

      {notice && (
        <div role="status" className="flex max-w-[520px] flex-wrap items-center gap-3 rounded-[14px] bg-[#EEF1FD] px-4.5 py-3.5 text-[15px] text-[#1E3FB0]">
          <span className="flex-1">{notice}</span>
          <button
            onClick={() => setNotice(null)}
            className="min-h-11 rounded-lg border border-[#C5D0F5] bg-white px-3 text-[13px] font-semibold"
          >
            Ok
          </button>
        </div>
      )}

      {doneMessage && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-[14px] bg-[#FFF4E5] px-4.5 py-3.5 text-[15px] text-[#7A3E00]">
          <strong>{doneMessage}</strong>
          <button
            onClick={() => setDoneMessage(null)}
            className="min-h-9 rounded-lg border border-[#E8C9A0] bg-white px-3 text-[13px] font-semibold"
          >
            Ok
          </button>
        </div>
      )}

      {longRunning && active && (
        <div role="status" className="flex max-w-[520px] flex-col gap-1 rounded-[14px] bg-[#FFF4E5] px-4.5 py-3.5 text-[15px] text-[#7A3E00]">
          <strong>Ainda está estudando?</strong>
          <span className="text-sm">
            O cronômetro está ligado há {formatDuration(elapsed)}. Se esqueceu ligado, pare a sessão e corrija a duração em seguida.
          </span>
        </div>
      )}

      {reviewing && (
        <div
          role="dialog"
          aria-labelledby="review-title"
          className="flex w-full max-w-[520px] flex-col gap-3.5 rounded-2xl border border-[#F3D9B5] bg-[#FFF9F0] p-5"
        >
          <strong id="review-title" className="text-[17px]">
            Esta sessão ficou com {formatDuration(reviewing.accumulated_seconds)}. Está certo?
          </strong>
          <span className="text-sm leading-normal text-[#3C4043]">
            Se o cronômetro ficou ligado sem você estudar, informe a duração real. Ela só pode ser menor que a registrada.
          </span>
          <DurationAdjuster
            id="review-duration"
            session={reviewing}
            onSaved={finishReview}
            onCancel={() => finishReview(reviewing)}
            cancelLabel="Está certo"
          />
        </div>
      )}

      {active && currentType === 'questoes' && (
        <div className="flex flex-wrap justify-center gap-4">
          <Counter
            id="feitas"
            label="Feitas"
            value={active.questions_done}
            onChange={(v) => setQuestions(active, v, active.questions_correct, setActive)}
          />
          <Counter
            id="acertos"
            label="Acertos"
            value={active.questions_correct}
            max={active.questions_done}
            onChange={(v) => setQuestions(active, active.questions_done, v, setActive)}
          />
        </div>
      )}

      {closing && (
        <div
          role="dialog"
          aria-labelledby="close-title"
          className="flex w-full max-w-[520px] flex-col gap-3.5 rounded-2xl border border-[#A9D3CC] bg-[#F2FAF8] p-5"
        >
          <strong id="close-title" className="text-[17px]">
            Finalizar sessão de questões
          </strong>
          <span className="text-sm leading-normal text-[#3C4043]">
            Tempo salvo: <strong>{formatDuration(closing.accumulated_seconds)}</strong>. Confira quantas questões você fez e
            quantas acertou.
          </span>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="close-feitas" className="text-[13px] font-medium text-muted">
                Questões feitas
              </label>
              <NumberField
                id="close-feitas"
                value={closing.questions_done}
                onCommit={(v) =>
                  setClosing({ ...closing, questions_done: v, questions_correct: Math.min(closing.questions_correct, v) })
                }
                className="h-12 rounded-[10px] border border-[#DADAD6] bg-white px-3 text-xl font-bold"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="close-acertos" className="text-[13px] font-medium text-muted">
                Acertos
              </label>
              <NumberField
                id="close-acertos"
                value={closing.questions_correct}
                max={closing.questions_done}
                onCommit={(v) => setClosing({ ...closing, questions_correct: v })}
                className="h-12 rounded-[10px] border border-[#DADAD6] bg-white px-3 text-xl font-bold"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button onClick={closeQuestions} className="min-h-12 rounded-xl bg-[#0F7B6C] px-5.5 text-[15px] font-semibold text-white">
              Salvar questões
            </button>
            <button onClick={() => setClosing(null)} className="min-h-12 rounded-xl px-3.5 text-sm font-medium text-muted">
              Agora não
            </button>
          </div>
          <span className="text-[13px] text-muted">
            Se pular, a sessão fica com o que foi marcado durante ela, e você pode editar depois no histórico de hoje.
          </span>
        </div>
      )}

      {!closing && !reviewing && (
        <div className="flex flex-wrap justify-center gap-3">
          {active ? (
            <>
              <button
                onClick={togglePause}
                disabled={busy}
                className="h-13 min-w-40 rounded-xl px-7 text-base font-semibold text-white disabled:opacity-60"
                style={{ background: current.color }}
              >
                {running ? 'Pausar' : 'Retomar'}
              </button>
              <button
                onClick={() => {
                  if (finishing.current) return
                  finishing.current = true
                  void finish(active, false)
                }}
                disabled={busy}
                className="h-13 min-w-40 rounded-xl border border-[#DADAD6] bg-white px-7 text-base font-semibold disabled:opacity-60"
              >
                Parar e salvar
              </button>
              {!confirmDiscard && (
                <button
                  onClick={() => setConfirmDiscard(true)}
                  disabled={busy}
                  className="h-13 rounded-xl px-4 text-sm font-medium text-muted hover:bg-chip"
                >
                  Descartar
                </button>
              )}
            </>
          ) : (
            <button
              onClick={start}
              disabled={busy}
              className="h-13 min-w-40 rounded-xl px-7 text-base font-semibold text-white disabled:opacity-60"
              style={{ background: current.color }}
            >
              Iniciar
            </button>
          )}
        </div>
      )}

      {confirmDiscard && active && (
        <div
          role="alertdialog"
          aria-labelledby="discard-title"
          className="flex flex-wrap items-center justify-center gap-3 rounded-[14px] border border-[#F1C9C5] bg-[#FDF3F2] px-4.5 py-3.5"
        >
          <span id="discard-title" className="text-sm text-[#8C1D18]">
            <strong>Descartar esta sessão?</strong> O tempo não será salvo.
          </span>
          <button onClick={discard} disabled={busy} className="min-h-10 rounded-[9px] bg-[#B3261E] px-3.5 text-sm font-semibold text-white">
            Descartar
          </button>
          <button
            onClick={() => setConfirmDiscard(false)}
            className="min-h-10 rounded-[9px] border border-[#DADAD6] bg-white px-3.5 text-sm font-semibold"
          >
            Manter sessão
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-[#B3261E]">
          {error}
        </p>
      )}
    </section>
  )
}

function Counter(props: { id: string; label: string; value: number; max?: number; onChange: (value: number) => void }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3">
      <label htmlFor={props.id} className="text-sm font-medium text-muted">
        {props.label}
      </label>
      <button
        aria-label={`Diminuir ${props.label.toLowerCase()}`}
        onClick={() => props.onChange(props.value - 1)}
        className="h-11 w-11 rounded-[10px] border border-[#DADAD6] bg-white text-xl"
      >
        −
      </button>
      <NumberField
        id={props.id}
        value={props.value}
        max={props.max}
        onCommit={props.onChange}
        className="h-11 w-[76px] rounded-[10px] border border-[#DADAD6] text-center text-[22px] font-bold"
      />
      <button
        aria-label={`Aumentar ${props.label.toLowerCase()}`}
        onClick={() => props.onChange(props.value + 1)}
        className="h-11 w-11 rounded-[10px] bg-[#0F7B6C] text-xl text-white"
      >
        +
      </button>
    </div>
  )
}
