import { createClient } from '@/lib/supabase/server'
import { NotesBoard } from '@/components/NotesBoard'
import type { Note, Subject } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function NotesPage() {
  const supabase = await createClient()
  const [notesRes, subjectsRes] = await Promise.all([
    supabase.from('notes').select('*').order('created_at', { ascending: false }),
    supabase.from('subjects').select('id, name').order('name'),
  ])

  return (
    <main className="mx-auto flex max-w-5xl flex-wrap items-start gap-6 px-6 pt-8 pb-14">
      <NotesBoard notes={(notesRes.data ?? []) as Note[]} subjects={(subjectsRes.data ?? []) as Subject[]} />
    </main>
  )
}
