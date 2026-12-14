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

const zoneParts = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

/** The wall clock in TIME_ZONE at `instant`, read as if it were UTC (ms) */
function wallClockMs(instant: number) {
  const parts = zoneParts.formatToParts(new Date(instant))
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)!.value)
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
}

/**
 * The instant when the wall clock in TIME_ZONE shows `day` (YYYY-MM-DD) at `time` (HH:MM).
 * Uses the zone's real offset on that date, so it stays right if daylight saving time
 * returns. A time skipped by a DST jump resolves to the first valid instant after it.
 */
export function localDateTime(day: string, time = '00:00') {
  const [y, mo, d] = day.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const wall = Date.UTC(y, mo - 1, d, h, mi)
  // Offset guess from the wall time, then refined with the offset at the guessed instant
  const first = wall - (wallClockMs(wall) - wall)
  const second = wall - (wallClockMs(first) - first)
  for (const candidate of [second, first]) {
    if (wallClockMs(candidate) === wall) return new Date(candidate)
  }
  // The wall time does not exist (clocks jumped forward): take the later candidate
  return new Date(Math.max(first, second))
}

/** Start of a local day as an ISO timestamp */
export function startOfLocalDayIso(day: string) {
  return localDateTime(day).toISOString()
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

/** Hours with one decimal, pt-BR style, for labels on dense charts: 1,5 · 0,8 · 12 */
export function formatHoursShort(totalSeconds: number) {
  const hours = Math.round((Math.max(0, totalSeconds) / 3600) * 10) / 10
  return hours.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
}

export function percent(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0
}
