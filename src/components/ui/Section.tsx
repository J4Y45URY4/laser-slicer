import { useId, useState, type ReactNode } from 'react'

interface SectionProps {
  step?: number
  title: string
  subtitle?: string
  badge?: ReactNode
  defaultOpen?: boolean
  open?: boolean
  onToggle?: () => void
  children: ReactNode
}

export function Section({
  step,
  title,
  subtitle,
  badge,
  defaultOpen = true,
  open: controlledOpen,
  onToggle,
  children,
}: SectionProps) {
  const contentId = useId()
  const [localOpen, setOpen] = useState(defaultOpen)
  const open = controlledOpen ?? localOpen

  return (
    <section className="workshop-section">
      <button
        type="button"
        onClick={onToggle ?? (() => setOpen((current) => !current))}
        aria-expanded={open}
        aria-controls={contentId}
        className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors focus-visible:-outline-offset-2"
      >
        {step !== undefined && (
          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-ink-800 font-mono text-[11px] text-laser-500 ring-1 ring-ink-700">
            {step}
          </span>
        )}
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="workshop-heading text-[28px] text-ink-100">{title}</span>
          {subtitle && (
            <span className="break-words text-xs leading-relaxed text-ink-400">{subtitle}</span>
          )}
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
      <div id={contentId} hidden={!open} className="space-y-3.5 px-4 pb-5">
        {open ? children : null}
      </div>
    </section>
  )
}
