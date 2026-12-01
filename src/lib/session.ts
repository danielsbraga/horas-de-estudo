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
