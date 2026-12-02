import { useEffect, useState } from 'react'

interface NumberInputProps {
  value: number
  onChange: (value: number) => void
  ariaLabel: string
  min?: number
  max?: number
  step?: number
  unit?: string
  disabled?: boolean
}

function clamp(value: number, min?: number, max?: number): number {
  return Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min ?? Number.NEGATIVE_INFINITY, value))
}

/** A number field that keeps a text draft so partial input like "0." stays editable. */
export function NumberInput({
  value,
  onChange,
  ariaLabel,
  min,
  max,
  step = 1,
  unit,
  disabled,
}: NumberInputProps) {
  const [draft, setDraft] = useState(String(value))

  useEffect(() => {
    setDraft(String(value))
  }, [value])

  function commit(raw: string) {
    const parsed = Number(raw)
    if (!Number.isFinite(parsed) || raw.trim() === '') {
      setDraft(String(value))
      return
    }
    const next = clamp(parsed, min, max)
    setDraft(String(next))
    if (next !== value) onChange(next)
  }

  return (
    <div
      className={`flex items-center overflow-hidden rounded-md bg-ink-850 ring-1 ring-white/5 transition focus-within:ring-laser-500/60 ${
        disabled ? 'opacity-40' : ''
      }`}
    >
      <input
        aria-label={ariaLabel}
        type="number"
        inputMode="decimal"
        value={draft}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(event) => {
          const raw = event.target.value
          setDraft(raw)
          // Commit complete numbers live; wait for the rest of "0." or "-".
          if (raw !== '' && Number.isFinite(Number(raw)) && !/[.-]$/.test(raw)) {
            onChange(clamp(Number(raw), min, max))
          }
        }}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commit(event.currentTarget.value)
            event.currentTarget.blur()
          }
        }}
        className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 font-mono text-[12px] tabular-nums text-ink-100 outline-none disabled:cursor-not-allowed"
      />
      {unit && (
        <span className="shrink-0 pr-2 font-mono text-[10px] uppercase tracking-wide text-ink-500">
          {unit}
        </span>
      )}
    </div>
  )
}
