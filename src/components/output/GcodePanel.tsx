import { useSlicerStore } from '@/store/useSlicerStore'

export function GcodePanel() {
  const flavor = useSlicerStore((state) => state.settings.machine.flavor)
  const feed = useSlicerStore((state) => state.settings.raster.feedMmMin)

  return (
    <section className="border-t border-white/5 p-3">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-ink-400">
          G-code preview
        </p>
        <span className="font-mono text-[9px] uppercase tracking-wider text-ink-500">stub</span>
      </div>
      <pre className="mt-2 h-44 overflow-auto rounded-lg bg-ink-950 p-2.5 font-mono text-[10px] leading-relaxed text-ink-500 ring-1 ring-white/5">
        {`; LaserSlicer — Ender 3 laser
; flavor: ${flavor}
; raster feed: ${feed} mm/min

; The slicing engine is not wired up yet.
; Exported files will start with:
G21        ; millimetres
G90        ; absolute
G94        ; feed per minute
M107       ; laser off
; ...
`}
      </pre>
      <p className="mt-2 text-[10px] leading-relaxed text-ink-500">
        The full file preview appears here once slicing lands.
      </p>
    </section>
  )
}
