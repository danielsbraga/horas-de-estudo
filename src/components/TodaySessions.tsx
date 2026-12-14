'use client'

import { Fragment, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { activity, type Session } from '@/lib/types'
import { formatDuration, formatTime } from '@/lib/format'
import { DurationAdjuster } from './DurationAdjuster'
import { NumberField } from './NumberField'

type Props = {
  sessions: Session[]
  subjectNames: Record<string, string>
}

// Today's finished sessions: durations can be lowered, Questions counts corrected, rows deleted
export function TodaySessions({ sessions, subjectNames }: Props) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [editing, setEditing] = useState<{ id: string; done: number; correct: number } | null>(null)
  const [adjusting, setAdjusting] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove(id: string) {
    setBusy(true)
    setError(null)
    const { error } = await supabase.from('sessions').delete().eq('id', id)
    setBusy(false)
    if (error) return setError(error.message)
    setConfirmDelete(null)
    router.refresh()
  }

  async function save() {
    if (!editing) return
    const correct = Math.min(editing.correct, editing.done)
    const { error } = await supabase
      .from('sessions')
      .update({ questions_done: editing.done, questions_correct: correct })
      .eq('id', editing.id)
    if (error) return setError(error.message)
    setEditing(null)
    router.refresh()
  }

  if (sessions.length === 0) return null

  const cell = 'px-5 py-3.5'

  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-white">
      <table className="w-full min-w-[760px] border-collapse text-sm">
        <thead>
          <tr className="text-left text-muted">
            {['Início', 'Tipo', 'Matéria', 'Duração', 'Questões'].map((h) => (
              <th key={h} className="border-b border-line px-5 py-3.5 font-medium">
                {h}
              </th>
            ))}
            <th className="border-b border-line px-5 py-3.5 font-medium">
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((s) => {
            const a = activity(s.type)
            const isEditing = editing?.id === s.id
            return (
              <Fragment key={s.id}>
              <tr className="border-b border-chip align-middle last:border-0">
                <td className={cell}>
                  {formatTime(s.started_at)}
                  {s.is_manual && (
                    <span className="ml-1.5 rounded-full bg-chip px-2 py-0.5 text-xs font-semibold text-muted">Manual</span>
                  )}
                </td>
                <td className={`${cell} font-semibold`} style={{ color: a.color }}>
                  {a.label}
                </td>
                <td className={cell}>{(s.subject_id && subjectNames[s.subject_id]) || 'Sem matéria'}</td>
                <td className={cell}>{formatDuration(s.accumulated_seconds)}</td>
                <td className={cell}>
                  {s.type !== 'questoes' ? (
                    <span className="text-muted">-</span>
                  ) : isEditing ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <NumberField
                        id={`done-${s.id}`}
                        aria-label="Questões feitas"
                        value={editing.done}
                        onCommit={(v) => setEditing({ ...editing, done: v, correct: Math.min(editing.correct, v) })}
                        className="h-10 w-20 rounded-lg border border-[#DADAD6] px-2 text-center"
                      />
                      <NumberField
                        id={`correct-${s.id}`}
                        aria-label="Acertos"
                        value={editing.correct}
                        max={editing.done}
                        onCommit={(v) => setEditing({ ...editing, correct: v })}
                        className="h-10 w-20 rounded-lg border border-[#DADAD6] px-2 text-center"
                      />
                      <button onClick={save} className="min-h-10 rounded-lg bg-[#0F7B6C] px-3 text-[13px] font-semibold text-white">
                        Salvar
                      </button>
                      <button onClick={() => setEditing(null)} className="min-h-10 rounded-lg px-2 text-[13px] text-muted">
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <span className="flex items-center gap-3">
                      {s.questions_done} ({s.questions_correct} certas)
                      <button
                        onClick={() => setEditing({ id: s.id, done: s.questions_done, correct: s.questions_correct })}
                        className="min-h-9 rounded-lg px-2 text-[13px] font-semibold text-[#2F5BEA] hover:bg-chip"
                      >
                        Editar
                      </button>
                    </span>
                  )}
                </td>
                <td className={`${cell} whitespace-nowrap text-right`}>
                  {confirmDelete === s.id ? (
                    <div role="alertdialog" aria-label="Confirmar exclusão" className="flex items-center justify-end gap-2">
                      <span className="text-[13px] text-[#8C1D18]">Excluir esta sessão?</span>
                      <button
                        onClick={() => remove(s.id)}
                        disabled={busy}
                        className="min-h-11 rounded-lg bg-[#B3261E] px-3 text-[13px] font-semibold text-white disabled:opacity-60"
                      >
                        Excluir
                      </button>
                      <button
                        onClick={() => setConfirmDelete(null)}
                        className="min-h-11 rounded-lg border border-[#DADAD6] bg-white px-3 text-[13px] font-semibold"
                      >
                        Manter
                      </button>
                    </div>
                  ) : (
                    adjusting !== s.id && (
                      <div className="flex justify-end gap-1">
                        {s.accumulated_seconds > 60 && (
                          <button
                            onClick={() => {
                              setConfirmDelete(null)
                              setAdjusting(s.id)
                            }}
                            className="min-h-11 rounded-lg px-2.5 text-[13px] font-semibold text-[#2F5BEA] hover:bg-chip"
                          >
                            Corrigir duração
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setAdjusting(null)
                            setConfirmDelete(s.id)
                          }}
                          className="min-h-11 rounded-lg px-2.5 text-[13px] font-semibold text-[#B3261E] hover:bg-chip"
                        >
                          Excluir
                        </button>
                      </div>
                    )
                  )}
                </td>
              </tr>
              {adjusting === s.id && (
                <tr className="border-b border-chip bg-ground last:border-0">
                  <td colSpan={6} className="px-5 py-4">
                    <div className="flex flex-col gap-2">
                      <span className="text-[13px] font-medium text-muted">
                        Duração real (no máximo {formatDuration(s.accumulated_seconds)})
                      </span>
                      <DurationAdjuster
                        id={`duration-${s.id}`}
                        session={s}
                        onSaved={() => {
                          setAdjusting(null)
                          router.refresh()
                        }}
                        onCancel={() => setAdjusting(null)}
                      />
                    </div>
                  </td>
                </tr>
              )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
      {error && (
        <p role="alert" className="px-5 pb-4 text-sm text-[#B3261E]">
          {error}
        </p>
      )}
    </div>
  )
}
