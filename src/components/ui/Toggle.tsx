interface ToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  disabled?: boolean
}

export function Toggle({ checked, onChange, label, disabled }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span
        aria-hidden="true"
        data-switch-track
        className={
          'relative h-6 w-11 rounded-full border transition-colors motion-reduce:transition-none ' +
          (checked ? 'border-laser-500 bg-laser-500' : 'border-ink-500 bg-ink-800')
        }
      >
        <span
          data-switch-thumb
          className={
            'absolute inset-y-0 left-0.5 my-auto size-[18px] rounded-full border border-ink-600 bg-white shadow-sm transition-transform motion-reduce:transition-none ' +
            (checked ? 'translate-x-5' : 'translate-x-0')
          }
        />
      </span>
    </button>
  )
}
