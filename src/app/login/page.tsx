'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

type Mode = 'password' | 'link'
type Status = 'idle' | 'busy' | 'sent' | 'error'

function translate(message: string) {
  if (/invalid login credentials/i.test(message)) return 'E-mail ou senha incorretos.'
  if (/rate limit/i.test(message)) return 'Limite de e-mails atingido. Tente de novo em até uma hora, ou entre com senha.'
  if (/signups not allowed|user not found/i.test(message)) return 'Não há conta com esse e-mail.'
  return message
}

export default function LoginPage() {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('erro') === 'link') {
      setStatus('error')
      setMessage('Esse link expirou ou foi aberto em outro navegador. Peça um novo link e abra no mesmo navegador.')
    }
  }, [])

  function fail(msg: string) {
    setStatus('error')
    setMessage(translate(msg))
  }

  async function onPassword(e: React.FormEvent) {
    e.preventDefault()
    setStatus('busy')
    const { error } = await createClient().auth.signInWithPassword({ email, password })
    if (error) return fail(error.message)
    router.replace('/')
    router.refresh()
  }

  async function onLink(e: React.FormEvent) {
    e.preventDefault()
    setStatus('busy')
    const { error } = await createClient().auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        shouldCreateUser: false,
      },
    })
    if (error) return fail(error.message)
    setStatus('sent')
  }

  function switchMode(next: Mode) {
    setMode(next)
    setStatus('idle')
    setMessage('')
  }

  const inputClass = 'h-11 rounded-[10px] border border-[#DADAD6] px-3 text-[15px]'

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="flex w-full max-w-sm flex-col gap-6 rounded-[20px] border border-line bg-white p-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">Horas de Estudo</h1>
          <p className="text-sm text-muted">
            {mode === 'password'
              ? 'Entre com seu e-mail e senha.'
              : 'Receba um link de acesso por e-mail. Use para o primeiro acesso ou se esqueceu a senha.'}
          </p>
        </div>

        {status === 'sent' ? (
          <p className="rounded-xl bg-[#E5F2F0] p-4 text-sm text-[#0B5A4F]">
            Link enviado para <strong>{email}</strong>. Abra no mesmo navegador. Depois de entrar, vá em <strong>Conta</strong> para definir sua senha.
          </p>
        ) : (
          <form onSubmit={mode === 'password' ? onPassword : onLink} className="flex flex-col gap-3">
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
              className={inputClass}
            />
            {mode === 'password' && (
              <>
                <label htmlFor="password" className="text-[13px] font-medium text-muted">
                  Senha
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClass}
                />
              </>
            )}
            <button
              type="submit"
              disabled={status === 'busy'}
              className="mt-1 h-12 rounded-xl bg-ink text-base font-semibold text-white disabled:opacity-60"
            >
              {status === 'busy' ? 'Aguarde...' : mode === 'password' ? 'Entrar' : 'Enviar link'}
            </button>
            {status === 'error' && (
              <p role="alert" className="text-sm text-[#B3261E]">
                {message}
              </p>
            )}
          </form>
        )}

        <button
          type="button"
          onClick={() => switchMode(mode === 'password' ? 'link' : 'password')}
          className="min-h-11 text-sm font-medium text-[#2F5BEA] hover:underline"
        >
          {mode === 'password' ? 'Primeiro acesso ou esqueceu a senha? Receber link' : 'Voltar para login com senha'}
        </button>
      </div>
    </main>
  )
}
