'use client'

import { useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Session } from '@/lib/types'
import { formatDuration } from '@/lib/format'
import { adjustErrorMessage } from '@/lib/session'
import { NumberField } from './NumberField'

type Props = {
  id: string
  session: Session
  onSaved: (session: Session) => void
  onCancel: () => void
  cancelLabel?: string
}

// Lowers the duration of a finished session through adjust_session_duration.
// The database only accepts a shorter duration; the inputs mirror that limit.
export function DurationAdjuster({ id, session, onSaved, onCancel, cancelLabel = 'Cancelar' }: Props) {
  const supabase = useMemo(() => createClient(), [])
  const recorded = session.accumulated_seconds
  const [hours, setHours] = useState(Math.floor(recorded / 3600))
  const [minutes, setMinutes] = useState(Math.floor((recorded % 3600) / 60))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const seconds = (hours * 60 + minutes) * 60

  async function save() {
    setError(null)
    if (seconds < 60) return setError('A duração precisa ser de pelo menos 1 minuto.')
    if (seconds > recorded) return setError(`A duração corrigida não pode passar de ${formatDuration(recorded)}.`)
    setBusy(true)
    const { data, error } = await supabase.rpc('adjust_session_duration', { p_id: session.id, p_seconds: seconds })
    setBusy(false)
    if (error) return setError(adjustErrorMessage(error.message))
    onSaved(data as Session)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2.5">
        <label htmlFor={`${id}-hours`} className="flex items-center gap-1.5 text-sm text-muted">
          <NumberField
            id={`${id}-hours`}
            aria-label="Horas"
            value={hours}
            max={Math.floor(recorded / 3600)}
            onCommit={setHours}
            className="h-11 w-16 rounded-[10px] border border-[#DADAD6] bg-white text-center text-lg font-bold text-ink"
          />
          h
        </label>
        <label htmlFor={`${id}-minutes`} className="flex items-center gap-1.5 text-sm text-muted">
          <NumberField
            id={`${id}-minutes`}
            aria-label="Minutos"
            value={minutes}
            max={59}
            onCommit={setMinutes}
            className="h-11 w-16 rounded-[10px] border border-[#DADAD6] bg-white text-center text-lg font-bold text-ink"
          />
          min
        </label>
        <button
          onClick={save}
          disabled={busy}
          className="min-h-11 rounded-[10px] bg-ink px-4 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? 'Salvando...' : 'Salvar duração'}
        </button>
        <button onClick={onCancel} disabled={busy} className="min-h-11 rounded-[10px] px-3 text-sm font-medium text-muted hover:bg-chip">
          {cancelLabel}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-[#B3261E]">
          {error}
        </p>
      )}
    </div>
  )
}
