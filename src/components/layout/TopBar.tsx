import { FLAVOR_INFO } from '@/lib/defaults'
import { useExportGcode } from '@/hooks/useExportGcode'
import { useSlicerStore } from '@/store/useSlicerStore'

export function TopBar() {
  const flavor = useSlicerStore((state) => state.settings.machine.flavor)
  const info = FLAVOR_INFO[flavor]
  const { canExport, exportGcode, filename } = useExportGcode()

  return (
    <header className="flex min-h-16 shrink-0 items-center gap-2 py-2 sm:gap-3 border-b border-ink-700 bg-ink-900/80 px-3 backdrop-blur sm:px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="text-laser-500 grid size-10 shrink-0 place-items-center rounded-xl bg-laser-500/10 ring-1 ring-laser-500/30">
          <svg viewBox="0 0 32 32" className="size-5" aria-hidden="true">
            <circle cx="16" cy="16" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path
              d="M16 3v5.5M16 23.5V29M3 16h5.5M23.5 16H29"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <circle cx="16" cy="16" r="1.8" fill="currentColor" />
          </svg>
        </span>
        <div className="grid min-w-0 gap-0.5">
          <h1 className="workshop-heading text-[34px] text-ink-100">LaserSlicer</h1>
          <p className="text-[11px] leading-snug text-ink-500">Laser engraving workspace</p>
        </div>
      </div>

      <div className="ml-2 hidden items-center gap-1.5 sm:flex">
        <span className="rounded-full bg-laser-500/10 px-2 py-0.5 font-mono text-[10px] text-laser-400 ring-1 ring-laser-500/25">
          {info.short}
        </span>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={exportGcode}
          disabled={!canExport}
          title={canExport ? `Download ${filename}` : 'Waiting for the slicer to finish'}
          className="rounded-lg bg-laser-500 px-3 py-1.5 text-[11px] font-semibold text-white min-h-11 shadow-sm transition hover:bg-laser-400 disabled:cursor-not-allowed disabled:bg-ink-700 disabled:text-ink-400 disabled:shadow-none"
        >
          Download G-code
        </button>
      </div>
    </header>
  )
}
