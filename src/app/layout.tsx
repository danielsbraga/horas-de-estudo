import type { Metadata, Viewport } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Nav } from '@/components/Nav'
import { TimerBar } from '@/components/TimerBar'
import './globals.css'

export const metadata: Metadata = {
  title: 'Horas de Estudo',
  description: 'Controle pessoal de horas de estudo, revisão e questões',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
}

export const viewport: Viewport = {
  themeColor: '#F7F7F5',
}

async function signOut() {
  'use server'
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return (
    <html lang="pt-BR">
      <body className="min-h-screen">
        {user && (
          <header className="border-b border-line bg-white">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink">
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="13" r="8" />
                    <path d="M12 9v4l2 2" />
                    <path d="M9 2h6" />
                  </svg>
                </div>
                <span className="text-[17px] font-bold tracking-tight">Horas de Estudo</span>
              </div>
              <div className="flex items-center gap-2">
                <Nav />
                <form action={signOut}>
                  <button type="submit" className="rounded-lg px-3 py-2.5 text-sm font-medium text-muted hover:bg-chip">
                    Sair
                  </button>
                </form>
              </div>
            </div>
          </header>
        )}
        {user && <TimerBar />}
        {children}
      </body>
    </html>
  )
}
