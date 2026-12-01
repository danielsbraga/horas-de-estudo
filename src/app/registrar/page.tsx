import { createClient } from '@/lib/supabase/server'
import { ManualEntryForm } from '@/components/ManualEntryForm'
import type { Subject } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function ManualEntryPage() {
  const supabase = await createClient()
  const { data } = await supabase.from('subjects').select('id, name').order('name')

  return (
    <main className="mx-auto flex max-w-5xl justify-center px-6 pt-10 pb-14">
      <ManualEntryForm subjects={(data ?? []) as Subject[]} />
    </main>
  )
}
