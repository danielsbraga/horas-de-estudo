'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { ACTIVITIES, activity, type ActivityType, type Subject } from '@/lib/types'
import { formatDuration, localDay, startOfLocalDayIso } from '@/lib/format'
import { NumberField } from './NumberField'
import { SubjectPicker } from './SubjectPicker'

const QUICK = [25, 30, 50, 60]

/**
 * Start time for the entry: the given local time; for today without a time, "ending now"
 * but never before today's midnight (stats count a session on the day it starts, so an
 * earlier start would land on yesterday); noon for a past day.
 */
function startedAt(day: string, time: string, seconds: number) {
  if (time) return new Date(`${day}T${time}:00-03:00`)
  if (day === localDay()) {
    const midnight = new Date(startOfLocalDayIso(day)).getTime()
    return new Date(Math.max(Date.now() - seconds * 1000, midnight))
  }
  return new Date(`${day}T12:00:00-03:00`)
}

/** Seconds elapsed since today's local midnight */
function secondsSinceMidnight() {
  return Math.floor((Date.now() - new Date(startOfLocalDayIso(localDay())).getTime()) / 1000)
}

export function ManualEntryForm({ subjects: initialSubjects }: { subjects: Subject[] }) {
  const supabase = useMemo(() => createClient(), [])
  const [subjects, setSubjects] = useState(initialSubjects)
  const [type, setType] = useState<ActivityType>('estudo')
  const [subjectId, setSubjectId] = useState(initialSubjects[0]?.id ?? '')
  const [day, setDay] = useState(() => localDay())
  const [time, setTime] = useState('')
  const [hours, setHours] = useState(0)
  const [minutes, setMinutes] = useState(50)
  const [done, setDone] = useState(0)
  const [correct, setCorrect] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  const seconds = (hours * 60 + minutes) * 60
  const current = activity(type)

  async function save() {
    setError(null)
    if (seconds < 60) return setError('Informe uma duração de pelo menos 1 minuto.')
    if (day === localDay() && !time && seconds > secondsSinceMidnight() + 60) {
      return setError(
        `Hoje só se passaram ${formatDuration(secondsSinceMidnight())} desde a meia-noite. Para uma sessão maior, informe o horário de início ou escolha o dia anterior.`,
      )
    }
    const start = startedAt(day, time, seconds)
    if (start.getTime() + seconds * 1000 > Date.now() + 60_000) {
      return setError('A sessão não pode terminar no futuro. Confira a data e o horário de início.')
    }
    setBusy(true)
    const { error } = await supabase.rpc('log_manual_session', {
      p_type: type,
      p_subject_id: subjectId || null,
      p_started_at: start.toISOString(),
      p_seconds: seconds,
      p_questions_done: type === 'questoes' ? done : 0,
      p_questions_correct: type === 'questoes' ? Math.min(correct, done) : 0,
    })
    setBusy(false)
    if (error) return setError(error.message)
    const subject = subjects.find((s) => s.id === subjectId)?.name ?? 'Sem matéria'
    const dayLabel = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
      new Date(`${day}T12:00:00Z`),
    )
    setSaved(`${current.label} de ${formatDuration(seconds)} em ${subject}, ${dayLabel}.`)
  }

  function reset() {
    setSaved(null)
    setTime('')
    setDone(0)
    setCorrect(0)
  }

  const field = 'h-11 rounded-[10px] border border-[#DADAD6] bg-white px-3 text-[15px]'
  const labelClass = 'text-[13px] font-medium text-muted'

  return (
    <div className="flex w-full max-w-[520px] flex-col gap-5 rounded-[20px] border border-line bg-white p-7">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[22px] font-bold tracking-tight">Registrar tempo manualmente</h1>
          <p className="text-sm text-muted">Para uma sessão que você fez sem cronometrar.</p>
        </div>
        <Link href="/" aria-label="Fechar" className="flex h-11 w-11 items-center justify-center rounded-[10px] text-muted hover:bg-chip">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </Link>
      </div>

      {saved ? (
        <div role="status" className="flex flex-col gap-3.5 rounded-[14px] bg-[#E5F2F0] p-5 text-[#0B5A4F]">
          <strong className="text-base">Sessão salva</strong>
          <span className="text-sm leading-normal">
            {saved} Já aparece no resumo do dia e nas estatísticas, marcada como manual.
          </span>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/" className="flex min-h-11 items-center rounded-[10px] bg-[#0F7B6C] px-4 text-sm font-semibold text-white">
              Voltar ao cronômetro
            </Link>
            <button onClick={reset} className="min-h-11 rounded-[10px] border border-[#A9D3CC] bg-white px-4 text-sm font-semibold">
              Registrar outra
            </button>
          </div>
        </div>
      ) : (
        <>
          <div role="tablist" aria-label="Tipo de atividade" className="flex gap-1 rounded-xl bg-chip p-1">
            {ACTIVITIES.map((a) => (
              <button
                key={a.id}
                role="tab"
                aria-selected={a.id === type}
                onClick={() => setType(a.id)}
                className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[9px] px-3 text-[15px] font-semibold ${
                  a.id === type ? 'bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,0.08)]' : 'text-muted'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: a.color }} />
                {a.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="m-subject" className={labelClass}>
              Matéria
            </label>
            <SubjectPicker
              id="m-subject"
              subjects={subjects}
              value={subjectId}
              onChange={setSubjectId}
              onCreated={(s) => setSubjects((prev) => [...prev, s].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')))}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="m-date" className={labelClass}>
                Data
              </label>
              <input id="m-date" type="date" value={day} max={localDay()} onChange={(e) => setDay(e.target.value)} className={field} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="m-start" className={labelClass}>
                Início (opcional)
              </label>
              <input id="m-start" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={field} />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className={labelClass}>Duração</span>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex items-center gap-1.5 text-sm text-muted">
                <NumberField
                  id="m-hours"
                  aria-label="Horas"
                  value={hours}
                  max={23}
                  onCommit={setHours}
                  className="h-11 w-16 rounded-[10px] border border-[#DADAD6] text-center text-lg font-bold text-ink"
                />
                h
              </label>
              <label className="flex items-center gap-1.5 text-sm text-muted">
                <NumberField
                  id="m-minutes"
                  aria-label="Minutos"
                  value={minutes}
                  max={59}
                  onCommit={setMinutes}
                  className="h-11 w-16 rounded-[10px] border border-[#DADAD6] text-center text-lg font-bold text-ink"
                />
                min
              </label>
              <div className="flex flex-wrap gap-1.5">
                {QUICK.map((m) => {
                  const selected = hours * 60 + minutes === m
                  return (
                    <button
                      key={m}
                      onClick={() => {
                        setHours(Math.floor(m / 60))
                        setMinutes(m % 60)
                      }}
                      className={`min-h-10 rounded-full border px-3 text-[13px] font-semibold ${
                        selected ? 'border-ink bg-ink text-white' : 'border-[#DADAD6] bg-white'
                      }`}
                    >
                      {m} min
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {type === 'questoes' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="m-done" className={labelClass}>
                  Questões feitas
                </label>
                <NumberField
                  id="m-done"
                  value={done}
                  onCommit={(v) => {
                    setDone(v)
                    setCorrect((c) => Math.min(c, v))
                  }}
                  className={field}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="m-correct" className={labelClass}>
                  Acertos
                </label>
                <NumberField id="m-correct" value={correct} max={done} onCommit={setCorrect} className={field} />
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-[#B3261E]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2.5 pt-1">
            <Link href="/" className="flex min-h-12 items-center rounded-xl px-4.5 text-[15px] font-semibold">
              Cancelar
            </Link>
            <button
              onClick={save}
              disabled={busy}
              className="min-h-12 rounded-xl px-5.5 text-[15px] font-semibold text-white disabled:opacity-60"
              style={{ background: current.color }}
            >
              {busy ? 'Salvando...' : 'Salvar sessão'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
