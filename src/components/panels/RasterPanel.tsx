import { MAX_GRID_CELLS, RASTER_MODE_INFO } from '@/lib/defaults'
import { computeGridSize, resolvePlacement } from '@/lib/placement'
import type { RasterMode } from '@/lib/types'
import { useSlicerStore } from '@/store/useSlicerStore'
import { Field } from '../ui/Field'
import { Note } from '../ui/Note'
import { NumberInput } from '../ui/NumberInput'
import { Section } from '../ui/Section'
import { Segmented, type SegmentedOption } from '../ui/Segmented'
import { Slider } from '../ui/Slider'
import { Toggle } from '../ui/Toggle'

const MODES: ReadonlyArray<SegmentedOption<RasterMode>> = RASTER_MODE_INFO.map((mode) => ({
  value: mode.id,
  label: mode.label,
  hint: mode.blurb,
}))

export function RasterPanel() {
  const settings = useSlicerStore((state) => state.settings)
  const image = useSlicerStore((state) => state.image)
  const setRaster = useSlicerStore((state) => state.setRaster)
  const raster = settings.raster

  const rect = resolvePlacement(settings.bed, settings.placement, image)
  const grid = computeGridSize(rect, raster)
  const modeInfo = RASTER_MODE_INFO.find((mode) => mode.id === raster.mode)
  const gridTooLarge = grid !== null && grid.cells > MAX_GRID_CELLS

  return (
    <Section
      step={3}
      title="Engrave"
      subtitle={modeInfo ? `${modeInfo.label}${grid ? ` · ${grid.cols}×${grid.rows}` : ''}` : ''}
      badge={
        <span
          className={`size-1.5 rounded-full ${raster.enabled ? 'bg-laser-500' : 'bg-ink-600'}`}
          aria-hidden="true"
        />
      }
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[12px] text-ink-200">Raster engraving</p>
          <p className="text-[10px] text-ink-500">Burn the image line by line</p>
        </div>
        <Toggle
          label="Enable raster engraving"
          checked={raster.enabled}
          onChange={(enabled) => setRaster({ enabled })}
        />
      </div>

      {!raster.enabled && <Note>Raster is off — only cut paths will be generated.</Note>}

      <Field label="Pattern">
        <Segmented
          label="Dithering pattern"
          value={raster.mode}
          options={MODES}
          onChange={(mode) => setRaster({ mode })}
          columns={2}
        />
      </Field>
      {modeInfo && <p className="-mt-1 text-[10px] leading-relaxed text-ink-500">{modeInfo.blurb}</p>}

      <div className="grid grid-cols-2 gap-2">
        <Field label="Dot pitch">
          <NumberInput
            ariaLabel="Dot pitch"
            value={raster.dotPitchMm}
            onChange={(dotPitchMm) => setRaster({ dotPitchMm })}
            min={0.05}
            max={2}
            step={0.01}
            unit="mm"
          />
        </Field>
        <Field label="Line spacing">
          <NumberInput
            ariaLabel="Line spacing"
            value={raster.lineSpacingMm}
            onChange={(lineSpacingMm) => setRaster({ lineSpacingMm })}
            min={0.05}
            max={2}
            step={0.01}
            unit="mm"
          />
        </Field>
      </div>

      <Field label="Power">
        <Slider
          ariaLabel="Raster power"
          value={raster.powerPct}
          onChange={(powerPct) => setRaster({ powerPct })}
          min={0}
          max={100}
          unit="%"
        />
      </Field>

      <Field label="Feed rate">
        <NumberInput
          ariaLabel="Raster feed rate"
          value={raster.feedMmMin}
          onChange={(feedMmMin) => setRaster({ feedMmMin })}
          min={100}
          max={12000}
          step={100}
          unit="mm/min"
        />
      </Field>

      <div className="border-t border-white/5 pt-3">
        <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.12em] text-ink-400">
          Tone
        </p>
        <div className="space-y-2.5">
          <Field label="Brightness">
            <Slider
              ariaLabel="Brightness"
              value={raster.brightness}
              onChange={(brightness) => setRaster({ brightness })}
              min={-100}
              max={100}
            />
          </Field>
          <Field label="Contrast">
            <Slider
              ariaLabel="Contrast"
              value={raster.contrast}
              onChange={(contrast) => setRaster({ contrast })}
              min={-100}
              max={100}
            />
          </Field>
          <Field label="Gamma">
            <Slider
              ariaLabel="Gamma"
              value={raster.gamma}
              onChange={(gamma) => setRaster({ gamma })}
              min={0.2}
              max={3}
              step={0.05}
              format={(value) => value.toFixed(2)}
            />
          </Field>
        </div>
      </div>

      <div className="space-y-2 border-t border-white/5 pt-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-ink-300">Invert image</span>
          <Toggle
            label="Invert image"
            checked={raster.invert}
            onChange={(invert) => setRaster({ invert })}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-ink-300">Serpentine scan</span>
          <Toggle
            label="Serpentine scan"
            checked={raster.serpentine}
            onChange={(serpentine) => setRaster({ serpentine })}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Field label="Min power">
          <Slider
            ariaLabel="Minimum power"
            value={raster.minPowerPct}
            onChange={(minPowerPct) => setRaster({ minPowerPct })}
            min={0}
            max={40}
            unit="%"
          />
        </Field>
        <Field label="Levels">
          <NumberInput
            ariaLabel="Grayscale levels"
            value={raster.quantizeLevels}
            onChange={(quantizeLevels) => setRaster({ quantizeLevels })}
            min={2}
            max={64}
            step={1}
            disabled={raster.mode !== 'grayscale'}
          />
        </Field>
      </div>

      {grid && (
        <Note tone={gridTooLarge ? 'warn' : 'info'}>
          Grid {grid.cols} × {grid.rows} = {grid.cells.toLocaleString()} cells
          {gridTooLarge ? ' — above the 16 M guard, raise the pitch or shrink the image.' : '.'}
        </Note>
      )}
    </Section>
  )
}
