export interface SegmentedOption<T extends string | number> {
  value: T
  label: string
  hint?: string
}

interface SegmentedProps<T extends string | number> {
  value: T
  options: ReadonlyArray<SegmentedOption<T>>
  onChange: (value: T) => void
  label: string
  columns?: 1 | 2 | 3
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  columns,
}: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={columns === 2 ? 'grid grid-cols-2 gap-1.5' : 'flex flex-wrap gap-1.5'}
    >
      {options.map((option) => {
        const active = option.value === value
        const defaultTabStop =
          !options.some((item) => item.value === value) && option === options[0]
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active || defaultTabStop ? 0 : -1}
            onKeyDown={(event) => {
              const offset =
                event.key === 'ArrowRight' || event.key === 'ArrowDown'
                  ? 1
                  : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                    ? -1
                    : 0
              if (!offset) return
              event.preventDefault()
              const index = (options.indexOf(option) + offset + options.length) % options.length
              onChange(options[index].value)
              event.currentTarget.parentElement
                ?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
                [index]?.focus()
            }}
            title={option.hint}
            onClick={() => onChange(option.value)}
            className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors ${
              active
                ? 'bg-laser-500/15 text-laser-400 ring-1 ring-laser-500/40'
                : 'bg-ink-850 text-ink-300 ring-1 ring-ink-700 hover:bg-ink-800 hover:text-ink-100'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
