'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

const MIN_LENGTH = 8

export default function AccountPage() {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [status, setStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState('')

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < MIN_LENGTH) {
      setStatus('error')
      return setMessage(`A senha precisa ter pelo menos ${MIN_LENGTH} caracteres.`)
    }
    if (password !== confirm) {
      setStatus('error')
      return setMessage('As senhas não coincidem.')
    }
    setStatus('busy')
    const { error } = await createClient().auth.updateUser({ password })
    if (error) {
      setStatus('error')
      return setMessage(
        /different from the old/i.test(error.message) ? 'A nova senha precisa ser diferente da atual.' : error.message,
      )
    }
    setPassword('')
    setConfirm('')
    setStatus('done')
  }

  const inputClass = 'h-11 rounded-[10px] border border-[#DADAD6] px-3 text-[15px]'

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 pt-10 pb-14">
      <h1 className="text-[28px] font-bold tracking-tight">Conta</h1>

      <section className="flex max-w-md flex-col gap-4 rounded-2xl border border-line bg-white p-6">
        <div className="flex flex-col gap-1">
          <h2 className="text-[17px] font-bold">Senha</h2>
          <p className="text-sm text-muted">
            Defina uma senha para entrar sem depender de e-mail. Se já tem uma, isto a substitui.
          </p>
        </div>

        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <label htmlFor="new-password" className="text-[13px] font-medium text-muted">
            Nova senha
          </label>
          <input
            id="new-password"
            type="password"
            required
            autoComplete="new-password"
            minLength={MIN_LENGTH}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
          <label htmlFor="confirm-password" className="text-[13px] font-medium text-muted">
            Confirmar senha
          </label>
          <input
            id="confirm-password"
            type="password"
            required
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className={inputClass}
          />
          <button
            type="submit"
            disabled={status === 'busy'}
            className="mt-1 h-12 rounded-xl bg-ink text-base font-semibold text-white disabled:opacity-60"
          >
            {status === 'busy' ? 'Salvando...' : 'Salvar senha'}
          </button>
          {status === 'done' && (
            <p role="status" className="rounded-xl bg-[#E5F2F0] p-3 text-sm text-[#0B5A4F]">
              Senha salva. Nos próximos acessos, entre com e-mail e senha.
            </p>
          )}
          {status === 'error' && (
            <p role="alert" className="text-sm text-[#B3261E]">
              {message}
            </p>
          )}
        </form>
      </section>
    </main>
  )
}
