import { useState, type ReactNode } from 'react'

interface SectionProps {
  step?: number
  title: string
  subtitle?: string
  badge?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}

export function Section({
  step,
  title,
  subtitle,
  badge,
  defaultOpen = true,
  children,
}: SectionProps) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <section className="border-b border-white/5 last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.025]"
      >
        {step !== undefined && (
          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-ink-800 font-mono text-[11px] text-laser-500 ring-1 ring-white/5">
            {step}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium tracking-wide text-ink-100">{title}</span>
          {subtitle && <span className="block truncate text-[11px] text-ink-400">{subtitle}</span>}
        </span>
        {badge}
        <svg
          viewBox="0 0 16 16"
          className={`size-4 shrink-0 text-ink-500 transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && <div className="space-y-3.5 px-4 pb-5">{children}</div>}
    </section>
  )
}
