export const TIME_ZONE = 'America/Sao_Paulo'

const pad = (n: number) => String(n).padStart(2, '0')

/** 01:24:37 */
export function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
}

/** 2h 05m, 45m, 0m */
export function formatDuration(totalSeconds: number) {
  const m = Math.floor(Math.max(0, totalSeconds) / 60)
  const h = Math.floor(m / 60)
  if (h === 0) return `${m}m`
  return `${h}h ${pad(m % 60)}m`
}

/** YYYY-MM-DD in Brazil local time */
export function localDay(date: Date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date)
}

/** Shift a YYYY-MM-DD string by n days */
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Start of a local day as an ISO timestamp (Brazil has no DST since 2019) */
export function startOfLocalDayIso(day: string) {
  return new Date(`${day}T00:00:00-03:00`).toISOString()
}

export function formatTime(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  )
}

export function formatLongDate(day: string) {
  return new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${day}T12:00:00Z`),
  )
}

export function percent(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0
}
