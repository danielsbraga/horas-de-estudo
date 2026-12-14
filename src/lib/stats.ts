import { ACTIVITIES, type ActivityType, type DailySummaryRow } from './types'
import { addDays, localDay } from './format'

export type Period = 'semana' | 'mes' | 'total'

export const PERIODS: { id: Period; label: string }[] = [
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mês' },
  { id: 'total', label: 'Total' },
]

export function parsePeriod(value: string | undefined): Period {
  return value === 'mes' || value === 'total' ? value : 'semana'
}

/** First day included in the period, or null for all time */
export function periodStart(period: Period, today = localDay()) {
  if (period === 'semana') return addDays(today, -6)
  if (period === 'mes') return addDays(today, -29)
  return null
}

type Totals = Record<ActivityType, number> & { questionsDone: number; questionsCorrect: number }

function emptyTotals(): Totals {
  return { estudo: 0, revisao: 0, questoes: 0, questionsDone: 0, questionsCorrect: 0 }
}

function add(t: Totals, r: DailySummaryRow) {
  t[r.type] += r.seconds
  t.questionsDone += r.questions_done
  t.questionsCorrect += r.questions_correct
}

export function totals(rows: DailySummaryRow[]) {
  const t = emptyTotals()
  rows.forEach((r) => add(t, r))
  return t
}

export type Bucket = { key: string; label: string } & Totals

const WEEKDAY = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MONTH = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** Daily buckets for week/month, monthly buckets for all time */
export function buckets(rows: DailySummaryRow[], period: Period, today = localDay()): Bucket[] {
  const map = new Map<string, Bucket>()

  if (period === 'total') {
    const months = [...new Set(rows.map((r) => r.day.slice(0, 7)))].sort()
    const first = months[0] ?? today.slice(0, 7)
    let cursor = first
    while (cursor <= today.slice(0, 7)) {
      const [y, m] = cursor.split('-').map(Number)
      map.set(cursor, { key: cursor, label: `${MONTH[m - 1]}/${String(y).slice(2)}`, ...emptyTotals() })
      cursor = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
    }
    rows.forEach((r) => {
      const b = map.get(r.day.slice(0, 7))
      if (b) add(b, r)
    })
  } else {
    const days = period === 'semana' ? 7 : 30
    for (let i = days - 1; i >= 0; i--) {
      const day = addDays(today, -i)
      const date = new Date(`${day}T12:00:00Z`)
      const label = period === 'semana' ? WEEKDAY[date.getUTCDay()] : String(date.getUTCDate())
      map.set(day, { key: day, label, ...emptyTotals() })
    }
    rows.forEach((r) => {
      const b = map.get(r.day)
      if (b) add(b, r)
    })
  }

  return [...map.values()]
}

export type SubjectRow = { name: string } & Totals

export function bySubject(rows: DailySummaryRow[]): SubjectRow[] {
  const map = new Map<string, SubjectRow>()
  rows.forEach((r) => {
    const key = r.subject_id ?? 'none'
    if (!map.has(key)) map.set(key, { name: r.subject_name, ...emptyTotals() })
    add(map.get(key)!, r)
  })
  const total = (s: SubjectRow) => ACTIVITIES.reduce((acc, a) => acc + s[a.id], 0)
  return [...map.values()].sort((a, b) => total(b) - total(a))
}

/**
 * Weeks covered by the period, for weekly averages: 30/7 for the month, and for all time
 * from the first recorded day to today. Anything shorter than a week counts as one week,
 * so a short history is not extrapolated upwards.
 */
export function periodWeeks(rows: DailySummaryRow[], period: Period, today = localDay()) {
  if (period === 'semana') return 1
  if (period === 'mes') return 30 / 7
  const first = rows.reduce<string | null>((min, r) => (min === null || r.day < min ? r.day : min), null)
  if (!first) return 1
  const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / 86_400_000) + 1
  return Math.max(days, 7) / 7
}

export function activeDays(rows: DailySummaryRow[]) {
  return new Set(rows.filter((r) => r.seconds > 0).map((r) => r.day)).size
}
