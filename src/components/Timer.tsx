'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ACTIVITIES, activity, type ActivityType, type Session, type Subject } from '@/lib/types'
import { formatClock } from '@/lib/format'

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
  const [newSubject, setNewSubject] = useState('')
  const [addingSubject, setAddingSubject] = useState(initialSubjects.length === 0)
  const [now, setNow] = useState(() => Date.now())
  const [clockOffset, setClockOffset] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Align the display with the database clock, which is the source of truth
  useEffect(() => {
    const sentAt = Date.now()
    supabase.rpc('server_now').then(({ data }) => {
      if (!data) return
      const roundTrip = Date.now() - sentAt
      setClockOffset(new Date(data as string).getTime() + roundTrip / 2 - Date.now())
    })
  }, [supabase])

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [])

  const running = Boolean(active?.resumed_at)
  const elapsed = active
    ? active.accumulated_seconds +
      (active.resumed_at
        ? Math.max(0, Math.floor((now + clockOffset - new Date(active.resumed_at).getTime()) / 1000))
        : 0)
    : 0

  const currentType = active?.type ?? type
  const current = activity(currentType)

  useEffect(() => {
    document.title = active ? `${formatClock(elapsed)} · ${current.label}` : 'Horas de Estudo'
  }, [active, elapsed, current.label])

  async function rpc(fn: string, args: Record<string, unknown>) {
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) {
      setError(error.message)
      return null
    }
    return data as Session | null
  }

  async function start() {
    const session = await rpc('start_session', { p_type: type, p_subject_id: subjectId || null })
    if (session) setActive(session)
  }

  async function togglePause() {
    if (!active) return
    const session = await rpc(running ? 'pause_session' : 'resume_session', { p_id: active.id })
    if (session) setActive(session)
  }

  async function stop() {
    if (!active) return
    const session = await rpc('stop_session', { p_id: active.id })
    if (session) {
      setActive(null)
      router.refresh()
    }
  }

  async function discard() {
    if (!active || !window.confirm('Descartar esta sessão? O tempo não será salvo.')) return
    setBusy(true)
    const { error } = await supabase.from('sessions').delete().eq('id', active.id)
    setBusy(false)
    if (error) return setError(error.message)
    setActive(null)
  }

  async function setQuestions(done: number, correct: number) {
    if (!active) return
    const d = Math.max(0, done)
    const c = Math.min(Math.max(0, correct), d)
    const previous = active
    setActive({ ...active, questions_done: d, questions_correct: c })
    const { error } = await supabase
      .from('sessions')
      .update({ questions_done: d, questions_correct: c })
      .eq('id', active.id)
    if (error) {
      setActive(previous)
      setError(error.message)
    }
  }

  async function addSubject(e: React.FormEvent) {
    e.preventDefault()
    const name = newSubject.trim()
    if (!name) return
    const { data, error } = await supabase.from('subjects').insert({ name }).select('id, name').single()
    if (error) return setError(error.code === '23505' ? 'Essa matéria já existe.' : error.message)
    const created = data as Subject
    setSubjects((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')))
    setSubjectId(created.id)
    setNewSubject('')
    setAddingSubject(false)
  }

  return (
    <section className="flex flex-col items-center gap-7 rounded-[20px] border border-line bg-white px-6 py-10 sm:px-8">
      <div role="tablist" aria-label="Tipo de atividade" className="flex flex-wrap justify-center gap-1 rounded-xl bg-chip p-1">
        {ACTIVITIES.map((a) => {
          const selected = a.id === currentType
          return (
            <button
              key={a.id}
              role="tab"
              aria-selected={selected}
              disabled={Boolean(active)}
              onClick={() => setType(a.id)}
              className={`flex min-h-11 items-center gap-2 rounded-[9px] px-5 text-[15px] font-semibold disabled:cursor-not-allowed ${
                selected ? 'bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,0.08)]' : 'text-muted'
              } ${active && !selected ? 'opacity-50' : ''}`}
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
        {addingSubject ? (
          <form onSubmit={addSubject} className="flex gap-2">
            <input
              id="materia"
              autoFocus
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Nome da matéria"
              maxLength={80}
              className="h-11 min-w-0 flex-1 rounded-[10px] border border-[#DADAD6] px-3 text-[15px]"
            />
            <button type="submit" className="h-11 rounded-[10px] bg-ink px-4 text-sm font-semibold text-white">
              Adicionar
            </button>
            {subjects.length > 0 && (
              <button type="button" onClick={() => setAddingSubject(false)} className="h-11 rounded-[10px] px-3 text-sm text-muted">
                Cancelar
              </button>
            )}
          </form>
        ) : (
          <select
            id="materia"
            value={subjectId}
            disabled={Boolean(active)}
            onChange={(e) => (e.target.value === '__new' ? setAddingSubject(true) : setSubjectId(e.target.value))}
            className="h-11 rounded-[10px] border border-[#DADAD6] bg-white px-3 text-[15px] disabled:bg-chip"
          >
            <option value="">Sem matéria</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value="__new">+ Nova matéria</option>
          </select>
        )}
      </div>

      <div className="flex flex-col items-center gap-1">
        <span className="text-[13px] font-semibold tracking-[0.08em] uppercase" style={{ color: current.color }}>
          {current.label}
          {active && !running ? ' · pausado' : ''}
        </span>
        <div
          aria-live="off"
          className="font-mono text-6xl font-semibold tracking-tight tabular-nums sm:text-8xl"
          style={{ opacity: active && !running ? 0.45 : 1 }}
        >
          {formatClock(elapsed)}
        </div>
      </div>

      {active && currentType === 'questoes' && (
        <div className="flex flex-wrap justify-center gap-4">
          <Counter
            label="Feitas"
            value={active.questions_done}
            onDec={() => setQuestions(active.questions_done - 1, active.questions_correct)}
            onInc={() => setQuestions(active.questions_done + 1, active.questions_correct)}
          />
          <Counter
            label="Acertos"
            value={active.questions_correct}
            onDec={() => setQuestions(active.questions_done, active.questions_correct - 1)}
            onInc={() => setQuestions(active.questions_done, active.questions_correct + 1)}
          />
        </div>
      )}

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
              onClick={stop}
              disabled={busy}
              className="h-13 min-w-40 rounded-xl border border-[#DADAD6] bg-white px-7 text-base font-semibold disabled:opacity-60"
            >
              Parar e salvar
            </button>
            <button onClick={discard} disabled={busy} className="h-13 rounded-xl px-4 text-sm font-medium text-muted hover:bg-chip">
              Descartar
            </button>
          </>
        ) : (
          <button
            onClick={start}
            disabled={busy || addingSubject}
            className="h-13 min-w-40 rounded-xl px-7 text-base font-semibold text-white disabled:opacity-60"
            style={{ background: current.color }}
          >
            Iniciar
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-[#B3261E]">
          {error}
        </p>
      )}
    </section>
  )
}

function Counter(props: { label: string; value: number; onDec: () => void; onInc: () => void }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-line px-4 py-3">
      <span className="text-sm font-medium text-muted">{props.label}</span>
      <button
        aria-label={`Diminuir ${props.label.toLowerCase()}`}
        onClick={props.onDec}
        className="h-11 w-11 rounded-[10px] border border-[#DADAD6] bg-white text-xl"
      >
        −
      </button>
      <span className="min-w-11 text-center text-[28px] font-bold tabular-nums">{props.value}</span>
      <button
        aria-label={`Aumentar ${props.label.toLowerCase()}`}
        onClick={props.onInc}
        className="h-11 w-11 rounded-[10px] bg-[#0F7B6C] text-xl text-white"
      >
        +
      </button>
    </div>
  )
}
