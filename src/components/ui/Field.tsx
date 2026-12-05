import type { ReactNode } from 'react'

interface FieldProps {
  label: string
  hint?: ReactNode
  children: ReactNode
}

export function Field({ label, hint, children }: FieldProps) {
  return (
    <div className="min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <span className="text-xs font-medium leading-snug text-ink-300">{label}</span>
        {hint && <span className="font-mono text-[11px] leading-snug text-ink-500">{hint}</span>}
      </div>
      {children}
    </div>
  )
}
