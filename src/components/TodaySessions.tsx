'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { activity, type Session } from '@/lib/types'
import { formatDuration, formatTime } from '@/lib/format'
import { NumberField } from './NumberField'

type Props = {
  sessions: Session[]
  subjectNames: Record<string, string>
}

// Today's finished sessions; Questions rows can have their counts corrected afterwards
export function TodaySessions({ sessions, subjectNames }: Props) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [editing, setEditing] = useState<{ id: string; done: number; correct: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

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
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="text-left text-muted">
            {['Início', 'Tipo', 'Matéria', 'Duração', 'Questões'].map((h) => (
              <th key={h} className="border-b border-line px-5 py-3.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sessions.map((s) => {
            const a = activity(s.type)
            const isEditing = editing?.id === s.id
            return (
              <tr key={s.id} className="border-b border-chip align-middle last:border-0">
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
              </tr>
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
