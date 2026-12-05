import { RASTER_MODE_INFO } from '@/lib/defaults'
import type { RasterMode } from '@/lib/types'
import { useSliceRuntimeStore } from '@/store/useSliceRuntimeStore'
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
  const cells = useSliceRuntimeStore((state) => state.stats?.rasterCells)
  const setRaster = useSlicerStore((state) => state.setRaster)
  const raster = settings.raster

  const modeInfo = RASTER_MODE_INFO.find((mode) => mode.id === raster.mode)

  return (
    <Section
      step={3}
      title="Engraving"
      defaultOpen={false}
      subtitle={modeInfo?.label}
      badge={
        <span
          className={`size-1.5 rounded-full ${raster.enabled ? 'bg-laser-500' : 'bg-ink-600'}`}
          aria-hidden="true"
        />
      }
    >
      <div className="flex items-center justify-between gap-3">
        <div className="setting-copy">
          <p className="text-xs font-medium leading-snug text-ink-200">Engraving</p>
          <p className="text-[11px] leading-relaxed text-ink-500">Burn the artwork line by line</p>
        </div>
        <Toggle
          label="Enable raster engraving"
          checked={raster.enabled}
          onChange={(enabled) => setRaster({ enabled })}
        />
      </div>

      {!raster.enabled && <Note>Raster is off — only cut paths will be generated.</Note>}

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

      <Field label="Engraving speed">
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

      <div className="flex items-center justify-between gap-3">
        <div className="setting-copy">
          <p className="text-xs font-medium text-ink-200">Bidirectional engraving</p>
          <p className="text-[11px] leading-relaxed text-ink-500">
            Plan both scan directions together to reduce travel between rows.
          </p>
        </div>
        <Toggle
          label="Bidirectional engraving"
          checked={raster.serpentine}
          onChange={(serpentine) => setRaster({ serpentine })}
        />
      </div>

      <label className="grid gap-1 text-xs font-medium text-ink-300">
        <span>Scan direction</span>
        <select
          className="min-h-10 rounded-lg border border-ink-700 bg-white px-2"
          value={raster.scanAxis ?? 'auto'}
          onChange={(event) =>
            setRaster({
              scanAxis:
                event.target.value === 'x' ? 'x' : event.target.value === 'y' ? 'y' : 'auto',
            })
          }
        >
          <option value="auto">Auto (compare X and Y)</option>
          <option value="x">Across the bed (X)</option>
          <option value="y">Along the bed (Y)</option>
        </select>
      </label>

      {(raster.scanAxis ?? 'auto') === 'auto' &&
        (!raster.serpentine || Math.abs(raster.dotPitchMm - raster.lineSpacingMm) >= 1e-9) && (
          <p className="text-xs leading-relaxed text-ink-500">
            Auto uses X with one-way scanning or unequal dot pitch and line spacing.
          </p>
        )}

      <details className="rounded-xl border border-ink-700">
        <summary className="cursor-pointer px-3 py-2.5 text-xs font-medium text-ink-300">
          Pattern, detail & tone
        </summary>
        <div className="space-y-3.5 px-3 pb-3 pt-1">
          <Field label="Pattern">
            <Segmented
              label="Dithering pattern"
              value={raster.mode}
              options={MODES}
              onChange={(mode) => setRaster({ mode })}
              columns={2}
            />
          </Field>
          {modeInfo && (
            <p className="-mt-1 text-[10px] leading-relaxed text-ink-500">{modeInfo.blurb}</p>
          )}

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

          <div className="border-t border-ink-700 pt-3">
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

          <div className="space-y-2 border-t border-ink-700 pt-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs leading-snug text-ink-300">Invert image</span>
              <Toggle
                label="Invert image"
                checked={raster.invert}
                onChange={(invert) => setRaster({ invert })}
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

          {cells ? (
            <Note>Job grid covers {cells.toLocaleString()} cells across the artwork.</Note>
          ) : null}
        </div>
      </details>
    </Section>
  )
}
