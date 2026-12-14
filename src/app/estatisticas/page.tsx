import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { ACTIVITIES, type DailySummaryRow } from '@/lib/types'
import { formatDuration, formatHoursShort, localDay, percent } from '@/lib/format'
import { activeDays, buckets, bySubject, parsePeriod, periodStart, periodWeeks, PERIODS, totals } from '@/lib/stats'

export const dynamic = 'force-dynamic'

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const period = parsePeriod((await searchParams).periodo)
  const today = localDay()
  const start = periodStart(period, today)

  const supabase = await createClient()
  let query = supabase.from('daily_summary').select('*').order('day')
  if (start) query = query.gte('day', start)
  const { data, error } = await query
  const rows = (data ?? []) as DailySummaryRow[]

  const t = totals(rows)
  const totalSeconds = t.estudo + t.revisao + t.questoes
  const series = buckets(rows, period, today)
  const subjects = bySubject(rows)
  const days = activeDays(rows)
  const weeks = periodWeeks(rows, period, today)
  // Week: label every bar in full. Month (30 bars) and all time: compact hours so labels fit
  const compact = period !== 'semana'
  // Dense periods get full-width charts, one above the other, so every labeled bar fits
  const chartWidth = compact
    ? { hours: 'flex-[1_1_100%]', questions: 'flex-[1_1_100%]' }
    : { hours: 'flex-[3_1_480px]', questions: 'flex-[2_1_320px]' }
  const barValue = (seconds: number) => (compact ? (seconds > 0 ? formatHoursShort(seconds) : '') : formatDuration(seconds))

  const maxHours = Math.max(1, ...series.map((b) => b.estudo + b.revisao + b.questoes))
  const maxQuestions = Math.max(1, ...series.map((b) => b.questionsDone))

  const rangeLabel =
    period === 'total'
      ? 'Todo o histórico'
      : `${fmtDay(start!)} a ${fmtDay(today)}`

  const netKpi =
    period === 'semana'
      ? { label: 'Total líquido', value: formatDuration(totalSeconds), note: 'Estudo + revisão + questões' }
      : {
          label: 'Média semanal',
          value: formatDuration(totalSeconds / weeks),
          note: `Total líquido ${formatDuration(totalSeconds)} em ${weeks.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} semanas`,
        }

  const kpis = [
    { ...netKpi, color: '#17181A', wide: true },
    { label: 'Horas de estudo', color: ACTIVITIES[0].color, value: formatDuration(t.estudo), note: days ? `Média ${formatDuration(t.estudo / days)} por dia estudado` : 'Sem registros' },
    { label: 'Horas de revisão', color: ACTIVITIES[1].color, value: formatDuration(t.revisao), note: `${percent(t.revisao, totalSeconds)}% do tempo total` },
    { label: 'Questões feitas', color: ACTIVITIES[2].color, value: String(t.questionsDone), note: `${t.questionsCorrect} acertos em ${formatDuration(t.questoes)}` },
    { label: 'Taxa de acerto', color: ACTIVITIES[2].color, value: `${percent(t.questionsCorrect, t.questionsDone)}%`, note: `Em ${t.questionsDone} questões` },
  ]

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 pt-10 pb-14">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] font-bold tracking-tight">Estatísticas</h1>
          <span className="text-sm text-muted">{rangeLabel}</span>
        </div>
        <nav aria-label="Período" className="flex gap-1 rounded-xl bg-chip p-1">
          {PERIODS.map((p) => (
            <Link
              key={p.id}
              href={p.id === 'semana' ? '/estatisticas' : `/estatisticas?periodo=${p.id}`}
              aria-current={p.id === period ? 'page' : undefined}
              className={`flex min-h-10 items-center rounded-[9px] px-4 text-sm font-semibold ${
                p.id === period ? 'bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,0.08)]' : 'text-muted'
              }`}
            >
              {p.label}
            </Link>
          ))}
        </nav>
      </div>

      {error && <p role="alert" className="text-sm text-[#B3261E]">{error.message}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((k) => (
          <div
            key={k.label}
            className={`flex flex-col gap-1.5 rounded-2xl border border-line bg-white p-5 ${'wide' in k && k.wide ? 'sm:col-span-2 lg:col-span-1' : ''}`}
          >
            <span className="flex items-center gap-2 text-sm font-medium text-muted">
              <span className="h-2 w-2 rounded-full" style={{ background: k.color }} />
              {k.label}
            </span>
            <span className="text-[32px] font-bold tracking-tight">{k.value}</span>
            <span className="text-[13px] text-muted">{k.note}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-4">
        <section className={`flex min-w-0 flex-col gap-5 rounded-2xl border border-line bg-white p-6 ${chartWidth.hours}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[17px] font-bold">Horas por {period === 'total' ? 'mês' : 'dia'}</h2>
            <Legend />
          </div>
          <BarChart
            labels={series.map((b) => b.label)}
            caption={compact ? 'Valores em horas' : undefined}
            bars={series.map((b) => ({
              title: `${b.label}: ${formatDuration(b.estudo + b.revisao + b.questoes)}`,
              value: barValue(b.estudo + b.revisao + b.questoes),
              segments: ACTIVITIES.map((a) => ({ color: a.color, ratio: b[a.id] / maxHours })),
            }))}
          />
        </section>

        <section className={`flex min-w-0 flex-col gap-5 rounded-2xl border border-line bg-white p-6 ${chartWidth.questions}`}>
          <h2 className="text-[17px] font-bold">Questões por {period === 'total' ? 'mês' : 'dia'}</h2>
          <BarChart
            labels={series.map((b) => b.label)}
            bars={series.map((b) => ({
              title: `${b.label}: ${b.questionsDone} questões, ${b.questionsCorrect} acertos`,
              value: compact && b.questionsDone === 0 ? '' : String(b.questionsDone),
              segments: [{ color: '#0F7B6C', ratio: b.questionsDone / maxQuestions }],
            }))}
          />
        </section>
      </div>

      <section className="overflow-x-auto rounded-2xl border border-line bg-white">
        <h2 className="px-5 pt-5 pb-1 text-[17px] font-bold">Por matéria</h2>
        {subjects.length === 0 ? (
          <p className="px-5 pt-2 pb-5 text-sm text-muted">Nenhuma sessão registrada neste período.</p>
        ) : (
          <table className="w-full min-w-[620px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-muted">
                {['Matéria', 'Estudo', 'Revisão', 'Questões', 'Acerto'].map((h) => (
                  <th key={h} className="border-b border-line px-5 py-3.5 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {subjects.map((s) => {
                const rate = percent(s.questionsCorrect, s.questionsDone)
                return (
                  <tr key={s.name} className="border-b border-chip last:border-0">
                    <td className="px-5 py-3.5 font-semibold">{s.name}</td>
                    <td className="px-5 py-3.5">{formatDuration(s.estudo)}</td>
                    <td className="px-5 py-3.5">{formatDuration(s.revisao)}</td>
                    <td className="px-5 py-3.5">{s.questionsDone}</td>
                    <td className="w-52 px-5 py-3.5">
                      {s.questionsDone > 0 ? (
                        <div className="flex items-center gap-2.5">
                          <div className="h-1.5 flex-1 rounded bg-[#E5F2F0]">
                            <div className="h-1.5 rounded bg-[#0F7B6C]" style={{ width: `${rate}%` }} />
                          </div>
                          <span className="min-w-9 font-semibold">{rate}%</span>
                        </div>
                      ) : (
                        <span className="text-muted">-</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
    </main>
  )
}

function fmtDay(day: string) {
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${day}T12:00:00Z`),
  )
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-4 text-[13px] text-muted">
      {ACTIVITIES.map((a) => (
        <span key={a.id} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: a.color }} />
          {a.label}
        </span>
      ))}
    </div>
  )
}

type Bar = { title: string; value: string; segments: { color: string; ratio: number }[] }

// Every bar shows its value; many bars (e.g. a month of days) get a smaller font so labels fit
function BarChart({ labels, bars, caption }: { labels: string[]; bars: Bar[]; caption?: string }) {
  const CHART = 190
  const dense = bars.length > 12
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto">
        <div className="flex flex-col gap-2" style={{ minWidth: bars.length * 22 }}>
          <div className="flex h-[220px] items-end justify-between gap-1.5 border-b border-line">
            {bars.map((b, i) => (
              <div key={i} title={b.title} className="flex flex-1 flex-col items-center gap-1.5">
                <span className={`whitespace-nowrap text-muted tabular-nums ${dense ? 'text-[10px] leading-none' : 'text-xs'}`}>
                  {b.value}
                </span>
                <div className="flex w-full max-w-11 flex-col-reverse gap-0.5">
                  {b.segments.map((s, j) =>
                    s.ratio > 0 ? (
                      <div
                        key={j}
                        className="first:rounded-b-none last:rounded-t"
                        style={{ height: Math.max(2, Math.round(s.ratio * CHART)), background: s.color }}
                      />
                    ) : null,
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-between gap-1.5">
            {labels.map((l, i) => (
              <span key={i} className="flex-1 text-center text-xs text-muted">{l}</span>
            ))}
          </div>
        </div>
      </div>
      {/* Outside the scrolling area so it stays visible on narrow screens */}
      {caption && <span className="text-right text-xs text-muted">{caption}</span>}
    </div>
  )
}
