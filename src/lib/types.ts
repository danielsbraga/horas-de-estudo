export type ActivityType = 'estudo' | 'revisao' | 'questoes'

export const ACTIVITIES: { id: ActivityType; label: string; color: string; soft: string }[] = [
  { id: 'estudo', label: 'Estudo', color: '#2F5BEA', soft: '#EEF1FD' },
  { id: 'revisao', label: 'Revisão', color: '#C2570C', soft: '#FBEFE6' },
  { id: 'questoes', label: 'Questões', color: '#0F7B6C', soft: '#E5F2F0' },
]

export function activity(id: ActivityType) {
  return ACTIVITIES.find((a) => a.id === id)!
}

export type Subject = {
  id: string
  name: string
}

export type Session = {
  id: string
  subject_id: string | null
  type: ActivityType
  started_at: string
  resumed_at: string | null
  ended_at: string | null
  accumulated_seconds: number
  questions_done: number
  questions_correct: number
  is_manual: boolean
  target_seconds: number | null
}

export type Note = {
  id: string
  subject_id: string | null
  body: string
  created_at: string
  resolved_at: string | null
}

export type DailySummaryRow = {
  day: string
  type: ActivityType
  subject_id: string | null
  subject_name: string
  session_count: number
  seconds: number
  questions_done: number
  questions_correct: number
}
