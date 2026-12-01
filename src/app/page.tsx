import { createClient } from '@/lib/supabase/server'
import { Timer } from '@/components/Timer'
import { ACTIVITIES, type DailySummaryRow, type Session, type Subject } from '@/lib/types'
import { formatDuration, formatLongDate, formatTime, localDay, percent, startOfLocalDayIso } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const supabase = await createClient()
  const today = localDay()

  const [subjectsRes, activeRes, summaryRes, sessionsRes] = await Promise.all([
    supabase.from('subjects').select('id, name').order('name'),
    supabase.from('sessions').select('*').is('ended_at', null).maybeSingle(),
    supabase.from('daily_summary').select('*').eq('day', today),
    supabase
      .from('sessions')
      .select('*')
      .not('ended_at', 'is', null)
      .gte('started_at', startOfLocalDayIso(today))
      .order('started_at', { ascending: true }),
  ])

  const subjects = (subjectsRes.data ?? []) as Subject[]
  const active = (activeRes.data ?? null) as Session | null
  const summary = (summaryRes.data ?? []) as DailySummaryRow[]
  const sessions = (sessionsRes.data ?? []) as Session[]
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]))

  const totals = ACTIVITIES.map((a) => {
    const rows = summary.filter((r) => r.type === a.id)
    return {
      ...a,
      seconds: rows.reduce((acc, r) => acc + r.seconds, 0),
      done: rows.reduce((acc, r) => acc + r.questions_done, 0),
      correct: rows.reduce((acc, r) => acc + r.questions_correct, 0),
    }
  })
  const totalSeconds = totals.reduce((acc, t) => acc + t.seconds, 0)

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 pt-10 pb-14">
      <Timer subjects={subjects} initialActive={active} />

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold">Hoje</h2>
          <span className="text-sm text-muted first-letter:uppercase">
            {formatLongDate(today)} · total líquido {formatDuration(totalSeconds)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {totals.map((t) => (
            <div key={t.id} className="flex flex-col gap-1.5 rounded-2xl border border-line bg-white p-5">
              <span className="flex items-center gap-2 text-sm font-medium text-muted">
                <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />
                {t.label}
              </span>
              {t.id === 'questoes' ? (
                <>
                  <span className="text-[32px] font-bold tracking-tight">
                    {t.done} <span className="text-base font-medium text-muted">em {formatDuration(t.seconds)}</span>
                  </span>
                  <span className="text-[13px] text-muted">
                    {t.correct} acertos · {percent(t.correct, t.done)}% de aproveitamento
                  </span>
                </>
              ) : (
                <span className="text-[32px] font-bold tracking-tight">{formatDuration(t.seconds)}</span>
              )}
            </div>
          ))}
        </div>

        {sessions.length > 0 && (
          <div className="overflow-x-auto rounded-2xl border border-line bg-white">
            <table className="w-full min-w-[560px] border-collapse text-sm">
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
                  const a = ACTIVITIES.find((x) => x.id === s.type)!
                  return (
                    <tr key={s.id} className="border-b border-chip last:border-0">
                      <td className="px-5 py-3.5">{formatTime(s.started_at)}</td>
                      <td className="px-5 py-3.5 font-semibold" style={{ color: a.color }}>
                        {a.label}
                      </td>
                      <td className="px-5 py-3.5">{(s.subject_id && subjectName.get(s.subject_id)) || 'Sem matéria'}</td>
                      <td className="px-5 py-3.5">{formatDuration(s.accumulated_seconds)}</td>
                      <td className="px-5 py-3.5">
                        {s.type === 'questoes' ? `${s.questions_done} (${s.questions_correct} certas)` : <span className="text-muted">-</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  )
}
