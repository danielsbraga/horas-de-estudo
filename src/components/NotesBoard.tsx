'use client'

import { useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Note, Subject } from '@/lib/types'
import { TIME_ZONE } from '@/lib/format'

type Filter = 'abertas' | 'resolvidas' | 'todas'

const FILTERS: [Filter, string][] = [
  ['abertas', 'Abertas'],
  ['resolvidas', 'Resolvidas'],
  ['todas', 'Todas'],
]

function formatNoteDate(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function NotesBoard({ notes: initialNotes, subjects }: { notes: Note[]; subjects: Subject[] }) {
  const supabase = useMemo(() => createClient(), [])
  const [notes, setNotes] = useState(initialNotes)
  const [filter, setFilter] = useState<Filter>('abertas')
  const [subjectId, setSubjectId] = useState('')
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const subjectName = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects])
  const visible = notes.filter((n) => filter === 'todas' || (filter === 'abertas' ? !n.resolved_at : n.resolved_at))
  const openCount = notes.filter((n) => !n.resolved_at).length

  async function save() {
    const body = draft.trim()
    if (!body) return
    setBusy(true)
    setError(null)
    const { data, error } = await supabase
      .from('notes')
      .insert({ body, subject_id: subjectId || null })
      .select('*')
      .single()
    setBusy(false)
    if (error) return setError(error.message)
    setNotes((prev) => [data as Note, ...prev])
    setDraft('')
    setFilter('abertas')
  }

  async function toggle(note: Note) {
    const resolved_at = note.resolved_at ? null : new Date().toISOString()
    setNotes((prev) => prev.map((n) => (n.id === note.id ? { ...n, resolved_at } : n)))
    const { error } = await supabase.from('notes').update({ resolved_at }).eq('id', note.id)
    if (error) {
      setNotes((prev) => prev.map((n) => (n.id === note.id ? note : n)))
      setError(error.message)
    }
  }

  return (
    <>
      <section className="flex min-w-0 flex-[1_1_340px] flex-col gap-4 rounded-2xl border border-line bg-white p-6">
        <h1 className="text-[22px] font-bold tracking-tight">Nova anotação</h1>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="note-subject" className="text-[13px] font-medium text-muted">
            Matéria (opcional)
          </label>
          <select
            id="note-subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="h-11 rounded-[10px] border border-[#DADAD6] bg-white px-3 text-[15px]"
          >
            <option value="">Geral</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="note-text" className="text-[13px] font-medium text-muted">
            O que você observou?
          </label>
          <textarea
            id="note-text"
            rows={7}
            maxLength={5000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ex.: as provas da banca cobram muito controle de constitucionalidade, e meu material trata pouco disso."
            className="resize-y rounded-[10px] border border-[#DADAD6] p-3 text-[15px] leading-normal"
          />
        </div>
        <button
          onClick={save}
          disabled={busy || !draft.trim()}
          className="h-12 rounded-xl bg-ink text-[15px] font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Salvando...' : 'Salvar anotação'}
        </button>
        <p className="text-[13px] text-muted">O cronômetro continua contando enquanto você escreve.</p>
        {error && (
          <p role="alert" className="text-sm text-[#B3261E]">
            {error}
          </p>
        )}
      </section>

      <section className="flex min-w-0 flex-[2_1_480px] flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[22px] font-bold tracking-tight">
            Anotações <span className="text-[15px] font-medium text-muted">{openCount} em aberto</span>
          </h2>
          <div role="tablist" aria-label="Filtrar" className="flex gap-1 rounded-xl bg-chip p-1">
            {FILTERS.map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={id === filter}
                onClick={() => setFilter(id)}
                className={`min-h-10 rounded-[9px] px-3.5 text-sm font-semibold ${
                  id === filter ? 'bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,0.08)]' : 'text-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#DADAD6] p-6 text-center text-sm text-muted">
            Nenhuma anotação aqui.
          </p>
        ) : (
          visible.map((n) => (
            <article
              key={n.id}
              className={`flex flex-col gap-2.5 rounded-2xl border border-line bg-white px-5 py-4.5 ${n.resolved_at ? 'opacity-60' : ''}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-chip px-2.5 py-0.5 text-xs font-semibold text-[#3C4043]">
                  {(n.subject_id && subjectName.get(n.subject_id)) || 'Geral'}
                </span>
                <span className="text-[13px] text-muted">{formatNoteDate(n.created_at)}</span>
                <button
                  onClick={() => toggle(n)}
                  className={`ml-auto min-h-9 rounded-lg px-3 text-[13px] font-semibold ${
                    n.resolved_at ? 'bg-[#E5F2F0] text-[#0B5A4F]' : 'border border-[#DADAD6] bg-white'
                  }`}
                >
                  {n.resolved_at ? 'Reabrir' : 'Marcar como resolvida'}
                </button>
              </div>
              <p className="text-[15px] leading-relaxed whitespace-pre-line">{n.body}</p>
            </article>
          ))
        )}
      </section>
    </>
  )
}
