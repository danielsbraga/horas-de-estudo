'use client'

import { useEffect, useState } from 'react'

type Props = {
  id: string
  value: number
  onCommit: (value: number) => void
  min?: number
  max?: number
  disabled?: boolean
  className?: string
  'aria-label'?: string
}

// Typed number input that commits on blur or Enter, so partial input ("1" on the way to "12")
// never triggers clamping or a database write.
export function NumberField({ id, value, onCommit, min = 0, max = 99999, disabled, className, ...rest }: Props) {
  const [draft, setDraft] = useState(String(value))

  useEffect(() => setDraft(String(value)), [value])

  function commit() {
    const parsed = parseInt(draft, 10)
    const next = Number.isNaN(parsed) ? value : Math.min(max, Math.max(min, parsed))
    setDraft(String(next))
    if (next !== value) onCommit(next)
  }

  return (
    <input
      id={id}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      disabled={disabled}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
      className={className}
      aria-label={rest['aria-label']}
    />
  )
}
