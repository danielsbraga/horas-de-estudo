import { createClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

// Daily Vercel cron hits this so the free Supabase project is never paused for inactivity
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
  const { error } = await supabase.rpc('server_now')

  return Response.json({ ok: !error, error: error?.message ?? null, at: new Date().toISOString() })
}
