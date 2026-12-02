import { FLAVOR_INFO } from '@/lib/defaults'
import { useExportGcode } from '@/hooks/useExportGcode'
import { useSlicerStore } from '@/store/useSlicerStore'

export function TopBar() {
  const flavor = useSlicerStore((state) => state.settings.machine.flavor)
  const bedWidth = useSlicerStore((state) => state.settings.bed.widthMm)
  const bedHeight = useSlicerStore((state) => state.settings.bed.heightMm)
  const info = FLAVOR_INFO[flavor]
  const { canExport, exportGcode, filename } = useExportGcode()

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-white/5 bg-ink-900/80 px-4 backdrop-blur">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-lg bg-ink-950 ring-1 ring-laser-500/30">
          <svg viewBox="0 0 32 32" className="size-5" aria-hidden="true">
            <circle cx="16" cy="16" r="6" fill="none" stroke="#ffb020" strokeWidth="1.8" />
            <path
              d="M16 3v5.5M16 23.5V29M3 16h5.5M23.5 16H29"
              stroke="#ffb020"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <circle cx="16" cy="16" r="1.8" fill="#ffb020" />
          </svg>
        </span>
        <div className="leading-tight">
          <h1 className="text-[13px] font-semibold tracking-wide text-ink-100">LaserSlicer</h1>
          <p className="text-[10px] text-ink-500">Ender 3 · image to G-code</p>
        </div>
      </div>

      <div className="ml-2 hidden items-center gap-1.5 sm:flex">
        <span className="rounded-full bg-ink-800 px-2 py-0.5 font-mono text-[10px] text-ink-300 ring-1 ring-white/5">
          {bedWidth} × {bedHeight} mm
        </span>
        <span className="rounded-full bg-laser-500/10 px-2 py-0.5 font-mono text-[10px] text-laser-400 ring-1 ring-laser-500/25">
          {info.short}
        </span>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <span className="hidden font-mono text-[10px] uppercase tracking-wider text-ink-500 md:inline">
          Runs offline
        </span>
        <button
          type="button"
          onClick={exportGcode}
          disabled={!canExport}
          title={canExport ? `Download ${filename}` : 'Waiting for the slicer to finish'}
          className="rounded-lg bg-laser-500 px-3 py-1.5 text-[11px] font-semibold text-ink-950 shadow-[0_0_20px_-6px_rgba(255,176,32,0.7)] transition hover:bg-laser-400 disabled:cursor-not-allowed disabled:bg-ink-700 disabled:text-ink-400 disabled:shadow-none"
        >
          Export .gcode
        </button>
      </div>
    </header>
  )
}
