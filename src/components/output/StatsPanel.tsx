import { MAX_GRID_CELLS } from '@/lib/defaults'
import { computeGridSize, formatDuration, placementOverflow, resolvePlacement } from '@/lib/placement'
import { useSlicerStore } from '@/store/useSlicerStore'
import { Note } from '../ui/Note'

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-white/5 py-1.5 last:border-b-0">
      <span className="text-[11px] text-ink-400">{label}</span>
      <span className="truncate font-mono text-[11px] tabular-nums text-ink-100">{value}</span>
    </div>
  )
}

export function StatsPanel() {
  const settings = useSlicerStore((state) => state.settings)
  const image = useSlicerStore((state) => state.image)

  const rect = resolvePlacement(settings.bed, settings.placement, image)
  const overflow = placementOverflow(rect, settings.bed)
  const grid = computeGridSize(rect, settings.raster)

  const warnings: string[] = []
  if (!image) warnings.push('No image loaded yet.')
  if (overflow) warnings.push(`Placement is ${overflow.total.toFixed(1)} mm outside the bed.`)
  if (grid && grid.cells > MAX_GRID_CELLS) {
    warnings.push(`Grid has ${grid.cells.toLocaleString()} cells, above the 16 M guard.`)
  }
  if (settings.machine.homeZ) warnings.push('Z homing is enabled — confirm the laser cannot crash.')
  if (!settings.raster.enabled && !settings.cut.enabled) {
    warnings.push('Raster and cut are both off; the job would be empty.')
  }

  return (
    <div className="flex flex-col">
      <div className="border-b border-white/5 px-4 py-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[12px] font-semibold tracking-wide text-ink-100">Job output</h2>
          <span className="rounded-full bg-ink-800 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-ink-400 ring-1 ring-white/5">
            Phase 0
          </span>
        </div>
        <p className="mt-0.5 text-[10px] text-ink-500">Previews update as you tune settings.</p>
      </div>

      <div className="space-y-4 p-4">
        <div>
          <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.12em] text-ink-400">
            Geometry
          </p>
          <Row label="Image" value={image ? `${image.width} × ${image.height} px` : '—'} />
          <Row
            label="Placement"
            value={rect ? `${rect.widthMm.toFixed(1)} × ${rect.heightMm.toFixed(1)} mm` : '—'}
          />
          <Row label="Grid" value={grid ? `${grid.cols} × ${grid.rows}` : '—'} />
          <Row label="Cells" value={grid ? grid.cells.toLocaleString() : '—'} />
        </div>

        <div>
          <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.12em] text-ink-400">
            Toolpath
          </p>
          <Row label="Burn length" value="—" />
          <Row label="Travel" value="—" />
          <Row label="Estimated time" value="—" />
          <Row label="G-code size" value="—" />
        </div>

        <div>
          <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-ink-400">
            Readiness
          </p>
          {warnings.length === 0 ? (
            <Note>Settings look ready. Load an image and run the job.</Note>
          ) : (
            <ul className="space-y-1.5">
              {warnings.map((warning) => (
                <li key={warning}>
                  <Note tone={warning.startsWith('No image') ? 'info' : 'warn'}>{warning}</Note>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-white/5 bg-ink-850 p-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-ink-200">G-code export</p>
            <span className="rounded-full bg-ink-800 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-ink-400">
              Phase 2
            </span>
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-ink-500">
            The serializer, run-length toolpaths and time estimate land in the next milestone.
          </p>
          <button
            type="button"
            disabled
            title="G-code export arrives in Phase 2"
            className="mt-2.5 w-full rounded-lg bg-ink-700 px-3 py-1.5 text-[11px] font-semibold text-ink-400 disabled:cursor-not-allowed"
          >
            Export .gcode
          </button>
        </div>

        <p className="font-mono text-[9px] leading-relaxed text-ink-500">
          {settings.machine.flavor === 'fan'
            ? 'M106/M107 · fan-port PWM'
            : settings.machine.flavor === 'laser'
              ? 'M3/M5 · Marlin laser'
              : 'M3/M5 · GRBL'}{' '}
          · S-max {settings.machine.sMax}
          <br />
          {settings.raster.enabled ? `${settings.raster.feedMmMin} mm/min raster` : 'raster off'}
          {settings.cut.enabled ? ` · ${settings.cut.feedMmMin} mm/min cut` : ' · cut off'}
          <br />
          {formatDuration(0)}
        </p>
      </div>
    </div>
  )
}
