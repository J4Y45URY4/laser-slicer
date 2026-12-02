interface SliderProps {
  value: number
  onChange: (value: number) => void
  ariaLabel: string
  min: number
  max: number
  step?: number
  unit?: string
  format?: (value: number) => string
  disabled?: boolean
}

export function Slider({
  value,
  onChange,
  ariaLabel,
  min,
  max,
  step = 1,
  unit,
  format,
  disabled,
}: SliderProps) {
  const readout = format ? format(value) : String(value)

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-[11px] tabular-nums text-ink-200">
          {readout}
          {unit && <span className="ml-0.5 text-ink-500">{unit}</span>}
        </span>
        <span className="font-mono text-[10px] text-ink-500">
          {min}–{max}
          {unit}
        </span>
      </div>
      <input
        aria-label={ariaLabel}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-3 w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
      />
    </div>
  )
}
