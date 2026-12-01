'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('erro') === 'link') {
      setStatus('error')
      setMessage('Esse link expirou ou foi aberto em outro navegador. Peça um novo link e abra no mesmo navegador.')
    }
  }, [])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setStatus('sending')
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        shouldCreateUser: true,
      },
    })
    if (error) {
      setStatus('error')
      setMessage(error.message)
    } else {
      setStatus('sent')
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="flex w-full max-w-sm flex-col gap-6 rounded-[20px] border border-line bg-white p-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">Horas de Estudo</h1>
          <p className="text-sm text-muted">Entre com seu e-mail. Você vai receber um link de acesso.</p>
        </div>

        {status === 'sent' ? (
          <p className="rounded-xl bg-[#E5F2F0] p-4 text-sm text-[#0B5A4F]">
            Link enviado para <strong>{email}</strong>. Abra o e-mail neste dispositivo para entrar.
          </p>
        ) : (
          <form onSubmit={onSubmit} className="flex flex-col gap-3">
            <label htmlFor="email" className="text-[13px] font-medium text-muted">
              E-mail
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 rounded-[10px] border border-[#DADAD6] px-3 text-[15px]"
            />
            <button
              type="submit"
              disabled={status === 'sending'}
              className="h-12 rounded-xl bg-ink text-base font-semibold text-white disabled:opacity-60"
            >
              {status === 'sending' ? 'Enviando...' : 'Enviar link'}
            </button>
            {status === 'error' && (
              <p role="alert" className="text-sm text-[#B3261E]">
                {message}
              </p>
            )}
          </form>
        )}
      </div>
    </main>
  )
}
