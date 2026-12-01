'use client'

import { useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Subject } from '@/lib/types'

type Props = {
  id: string
  subjects: Subject[]
  value: string
  onChange: (subjectId: string) => void
  onCreated: (subject: Subject) => void
  disabled?: boolean
}

const NEW = '__new'

// Subject select with an inline "+ Nova matéria" flow
export function SubjectPicker({ id, subjects, value, onChange, onCreated, disabled }: Props) {
  const supabase = useMemo(() => createClient(), [])
  const [adding, setAdding] = useState(subjects.length === 0)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function add() {
    const trimmed = name.trim()
    if (!trimmed) return
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.from('subjects').insert({ name: trimmed }).select('id, name').single()
    setBusy(false)
    if (error) return setError(error.code === '23505' ? 'Essa matéria já existe.' : error.message)
    onCreated(data as Subject)
    onChange((data as Subject).id)
    setName('')
    setAdding(false)
  }

  if (adding && !disabled) {
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex gap-2">
          <input
            id={id}
            autoFocus
            value={name}
            maxLength={80}
            placeholder="Nome da nova matéria"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void add()
              }
            }}
            className="h-11 min-w-0 flex-1 rounded-[10px] border border-[#DADAD6] px-3 text-[15px]"
          />
          <button
            type="button"
            onClick={add}
            disabled={busy}
            className="h-11 rounded-[10px] bg-ink px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            Adicionar
          </button>
          {subjects.length > 0 && (
            <button type="button" onClick={() => setAdding(false)} className="h-11 rounded-[10px] px-3 text-sm text-muted">
              Cancelar
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-[#B3261E]">
            {error}
          </p>
        )}
      </div>
    )
  }

  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      onChange={(e) => (e.target.value === NEW ? setAdding(true) : onChange(e.target.value))}
      className="h-11 rounded-[10px] border border-[#DADAD6] bg-white px-3 text-[15px] disabled:bg-chip"
    >
      <option value="">Sem matéria</option>
      {subjects.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
      <option value={NEW}>+ Nova matéria</option>
    </select>
  )
}
