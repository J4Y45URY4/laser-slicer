import { useExportGcode } from '@/hooks/useExportGcode'
import { MAX_GRID_CELLS } from '@/lib/defaults'
import {
  computeGridSize,
  formatBytes,
  formatDuration,
  placementOverflow,
  resolvePlacement,
} from '@/lib/placement'
import { useSlicerStore } from '@/store/useSlicerStore'
import { useSliceRuntimeStore } from '@/store/useSliceRuntimeStore'
import { Note } from '../ui/Note'

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-white/5 py-1.5 last:border-b-0">
      <span className="text-[11px] text-ink-400">{label}</span>
      <span className="truncate font-mono text-[11px] tabular-nums text-ink-100">{value}</span>
    </div>
  )
}

function statusLabel(status: string, hasImage: boolean): string {
  if (!hasImage) return 'idle'
  switch (status) {
    case 'slicing':
      return 'slicing'
    case 'ready':
      return 'live'
    case 'error':
      return 'error'
    default:
      return 'idle'
  }
}

function statusClass(status: string, hasImage: boolean): string {
  if (!hasImage) return 'text-ink-400 bg-ink-800'
  if (status === 'slicing') return 'text-laser-400 bg-laser-500/10'
  if (status === 'error') return 'text-danger-500 bg-danger-500/10'
  if (status === 'ready') return 'text-vector-500 bg-vector-500/10'
  return 'text-ink-400 bg-ink-800'
}

export function StatsPanel() {
  const settings = useSlicerStore((state) => state.settings)
  const image = useSlicerStore((state) => state.image)
  const status = useSliceRuntimeStore((state) => state.status)
  const stats = useSliceRuntimeStore((state) => state.stats)
  const runtimeError = useSliceRuntimeStore((state) => state.error)
  const { canExport, exportGcode, filename } = useExportGcode()

  const rect = resolvePlacement(settings.bed, settings.placement, image)
  const overflow = placementOverflow(rect, settings.bed)
  const grid = computeGridSize(rect, settings.raster)

  const rasterCells = stats?.rasterCells ?? grid?.cells ?? null
  const burnCells = stats?.burnCells ?? null
  const coverage =
    rasterCells !== null && burnCells !== null && rasterCells > 0
      ? (burnCells / rasterCells) * 100
      : null

  const warnings = new Set<string>()
  if (!image) warnings.add('No image loaded yet.')
  if (overflow) warnings.add(`Placement is ${overflow.total.toFixed(1)} mm outside the bed.`)
  if (grid && grid.cells > MAX_GRID_CELLS) {
    warnings.add(`Grid has ${grid.cells.toLocaleString()} cells, above the 16 M guard.`)
  }
  if (settings.machine.homeZ) warnings.add('Z homing is enabled — confirm the laser cannot crash.')
  if (settings.machine.moveToFocusZ && settings.machine.focusZMm <= 0) {
    warnings.add('Focus Z is 0, so no Z move will be emitted.')
  }
  if (settings.cut.enabled && settings.cut.liftZMm > 0 && settings.machine.focusZMm <= 0) {
    warnings.add('Cut Z hop needs a focus height above 0; hops are skipped.')
  }
  if (!settings.raster.enabled && !settings.cut.enabled) {
    warnings.add('Raster and cut are both off; the job would be empty.')
  }
  for (const warning of stats?.warnings ?? []) warnings.add(warning)
  const warningList = [...warnings]

  return (
    <div className="flex flex-col">
      <div className="border-b border-white/5 px-4 py-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[12px] font-semibold tracking-wide text-ink-100">Job output</h2>
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider ${statusClass(
              status,
              image !== null,
            )}`}
          >
            {statusLabel(status, image !== null)}
          </span>
        </div>
        <p className="mt-0.5 text-[10px] text-ink-500">Burn preview updates as you tune settings.</p>
      </div>

      <div className="space-y-4 p-4">
        {runtimeError && <Note tone="danger">{runtimeError}</Note>}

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
          <Row label="Cells" value={rasterCells !== null ? rasterCells.toLocaleString() : '—'} />
        </div>

        <div>
          <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.12em] text-ink-400">
            Burn preview
          </p>
          <Row label="Burn dots" value={burnCells !== null ? burnCells.toLocaleString() : '—'} />
          <Row
            label="Coverage"
            value={coverage !== null ? `${coverage.toFixed(1)} %` : '—'}
          />
          <Row
            label="Segments"
            value={stats ? stats.rasterSegments.toLocaleString() : '—'}
          />
          {settings.cut.enabled && (
            <>
              <Row
                label="Cut contours"
                value={stats ? stats.cutContours.toLocaleString() : '—'}
              />
              <Row
                label="Cut points"
                value={stats ? stats.cutPoints.toLocaleString() : '—'}
              />
              <Row
                label="Cut length"
                value={stats ? `${Math.round(stats.cutLengthMm).toLocaleString()} mm` : '—'}
              />
            </>
          )}
          <Row
            label="Burn length"
            value={stats ? `${Math.round(stats.burnLengthMm).toLocaleString()} mm` : '—'}
          />
          <Row
            label="Travel length"
            value={stats ? `${Math.round(stats.travelLengthMm).toLocaleString()} mm` : '—'}
          />
          <Row
            label="Estimated time"
            value={stats ? formatDuration(stats.estimatedSeconds) : '—'}
          />
          <Row
            label="G-code size"
            value={stats && stats.gcodeBytes > 0 ? formatBytes(stats.gcodeBytes) : '—'}
          />
        </div>

        <div>
          <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-ink-400">
            Readiness
          </p>
          {warningList.length === 0 ? (
            <Note>Settings look ready. Verify the burn preview, then export and dry-run on scrap.</Note>
          ) : (
            <ul className="space-y-1.5">
              {warningList.map((warning) => (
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
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider ${
                canExport ? 'bg-vector-500/10 text-vector-500' : 'bg-ink-800 text-ink-400'
              }`}
            >
              {canExport ? 'ready' : 'waiting'}
            </span>
          </div>
          <p className="mt-1 break-all font-mono text-[10px] leading-relaxed text-ink-500">
            {filename}
          </p>
          <button
            type="button"
            onClick={exportGcode}
            disabled={!canExport}
            title={canExport ? `Download ${filename}` : 'Waiting for the slicer to finish'}
            className="mt-2.5 w-full rounded-lg bg-laser-500 px-3 py-1.5 text-[11px] font-semibold text-ink-950 transition hover:bg-laser-400 disabled:cursor-not-allowed disabled:bg-ink-700 disabled:text-ink-400"
          >
            Export .gcode
          </button>
          <p className="mt-1.5 text-[10px] leading-relaxed text-ink-500">
            Always dry-run a new file with the laser disconnected or the power at zero.
          </p>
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
          {settings.cut.enabled
            ? ` · ${settings.cut.feedMmMin} mm/min cut × ${settings.cut.passes}`
            : ' · cut off'}
        </p>
      </div>
    </div>
  )
}
