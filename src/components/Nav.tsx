'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const LINKS = [
  { href: '/', label: 'Cronômetro' },
  { href: '/estatisticas', label: 'Estatísticas' },
  { href: '/anotacoes', label: 'Anotações' },
  { href: '/conta', label: 'Conta' },
]

export function Nav() {
  const pathname = usePathname()
  return (
    <nav className="flex flex-wrap gap-1">
      {LINKS.map((l) => {
        const active = pathname === l.href
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-lg px-3.5 py-2.5 text-sm ${active ? 'bg-chip font-semibold text-ink' : 'font-medium text-muted hover:bg-chip'}`}
          >
            {l.label}
          </Link>
        )
      })}
    </nav>
  )
}
