import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

// Only same-site relative paths are allowed as a post-login destination
function safeNext(value: string | null) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/'
}

// Magic link lands here with a one-time code that becomes a session cookie
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = safeNext(searchParams.get('next'))
  const supabase = await createClient()

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(`${origin}${next}`)
  }

  // A reused or cross-browser link fails the exchange, but the user may already be signed in
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (user) return NextResponse.redirect(`${origin}${next}`)

  return NextResponse.redirect(`${origin}/login?erro=link`)
}
