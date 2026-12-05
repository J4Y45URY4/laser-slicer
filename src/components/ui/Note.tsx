import type { ReactNode } from 'react'

type Tone = 'info' | 'warn' | 'danger'

const TONE_CLASS: Record<Tone, string> = {
  info: 'border-ink-700 bg-ink-850 text-ink-300',
  warn: 'border-laser-500/25 bg-laser-500/[0.07] text-laser-400/90',
  danger: 'border-danger-500/30 bg-danger-500/[0.08] text-danger-500',
}

interface NoteProps {
  tone?: Tone
  children: ReactNode
}

export function Note({ tone = 'info', children }: NoteProps) {
  return (
    <p className={`rounded-md border px-3 py-2 text-xs leading-relaxed ${TONE_CLASS[tone]}`}>
      {children}
    </p>
  )
}
