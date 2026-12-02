import type { ReactNode } from 'react'

interface FieldProps {
  label: string
  hint?: ReactNode
  children: ReactNode
}

export function Field({ label, hint, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-ink-400">
          {label}
        </span>
        {hint && <span className="font-mono text-[10px] text-ink-500">{hint}</span>}
      </div>
      {children}
    </div>
  )
}
