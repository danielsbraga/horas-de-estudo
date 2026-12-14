import type { Session } from './types'

/** Seconds counted so far, using the database clock (nowMs already offset). Capped at the countdown target. */
export function elapsedSeconds(session: Session, nowMs: number) {
  const running = session.resumed_at
    ? Math.max(0, Math.floor((nowMs - new Date(session.resumed_at).getTime()) / 1000))
    : 0
  const total = session.accumulated_seconds + running
  return session.target_seconds ? Math.min(total, session.target_seconds) : total
}

/** Seconds left on a countdown session, or null for a stopwatch session */
export function remainingSeconds(session: Session, nowMs: number) {
  if (!session.target_seconds) return null
  return Math.max(0, session.target_seconds - elapsedSeconds(session, nowMs))
}

/** A stopwatch running this long was probably forgotten: warn while open and review on stop */
export const LONG_SESSION_SECONDS = 3 * 60 * 60

/** True for a stopwatch (not countdown) session that has reached LONG_SESSION_SECONDS */
export function isLongStopwatch(session: Session, seconds: number) {
  return !session.target_seconds && seconds >= LONG_SESSION_SECONDS
}

/** Portuguese message for errors raised by adjust_session_duration */
export function adjustErrorMessage(message: string) {
  if (/at least 1 minute/i.test(message)) return 'A duração precisa ser de pelo menos 1 minuto.'
  if (/longer than recorded/i.test(message)) return 'A duração corrigida só pode ser menor que a registrada.'
  return message
}
