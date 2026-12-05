import { useState } from 'react'

const STORAGE_KEY = 'laserslicer.safety-dismissed'

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function SafetyBanner() {
  const [dismissed, setDismissed] = useState(readDismissed)

  if (dismissed) return null

  function dismiss() {
    setDismissed(true)
    try {
      window.localStorage.setItem(STORAGE_KEY, '1')
    } catch {
      // Storage can be unavailable in private mode; dismissing still works for this session.
    }
  }

  return (
    <div className="flex shrink-0 items-start gap-2.5 border-b border-pastel-peach bg-pastel-lemon px-3 py-2.5 sm:px-4">
      <svg
        viewBox="0 0 16 16"
        className="mt-0.5 size-4 shrink-0 text-peach-ink"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        aria-hidden="true"
      >
        <path d="M8 1.5 15 14H1L8 1.5Z" strokeLinejoin="round" />
        <path d="M8 6v3.5" strokeLinecap="round" />
        <circle cx="8" cy="11.8" r="0.7" fill="currentColor" stroke="none" />
      </svg>
      <p className="min-w-0 flex-1 text-xs leading-relaxed text-ink-300">
        <span className="font-semibold text-peach-ink">Laser safety.</span> Wear rated goggles,
        ventilate the work area and never leave the machine unattended. Test on scrap at low power
        before burning a real piece.
      </p>
      <button
        type="button"
        onClick={dismiss}
        className="shrink-0 rounded-md px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-peach-ink transition hover:bg-pastel-peach"
      >
        Got it
      </button>
    </div>
  )
}
