import { CUT_TOOLS } from '@/lib/drawnCut'
import { useSlicerStore } from '@/store/useSlicerStore'
import { useSliceRuntimeStore } from '@/store/useSliceRuntimeStore'
import { Field } from '../ui/Field'
import { Note } from '../ui/Note'
import { NumberInput } from '../ui/NumberInput'
import { Section } from '../ui/Section'
import { Slider } from '../ui/Slider'
import { Toggle } from '../ui/Toggle'

export function CutPanel() {
  const cut = useSlicerStore((state) => state.settings.cut)
  const focusZMm = useSlicerStore((state) => state.settings.machine.focusZMm)
  const art = useSlicerStore((state) => state.artwork.find((item) => item.id === state.selectedId))
  const setOperation = useSlicerStore((state) => state.setObjectOperation)
  const hasSource = useSlicerStore(
    (state) => state.artwork.length > 0 || state.cutShapes.length > 0,
  )
  const hasOutline = useSlicerStore((state) =>
    state.artwork.some((item) => item.cut === 'outline' || item.cut === 'sticker'),
  )
  const hasSticker = useSlicerStore((state) => state.artwork.some((item) => item.cut === 'sticker'))
  const cutShapes = useSlicerStore((state) => state.cutShapes)
  const removeCutShape = useSlicerStore((state) => state.removeCutShape)
  const setCut = useSlicerStore((state) => state.setCut)
  const status = useSliceRuntimeStore((state) => state.status)
  const stats = useSliceRuntimeStore((state) => state.stats)
  const slicing = status === 'slicing'

  return (
    <Section
      step={4}
      title="Cut paths"
      defaultOpen={false}
      subtitle={
        cut.enabled
          ? slicing
            ? 'Updating paths'
            : (stats?.cutContours ?? 0) + ' cut paths'
          : 'Optional · off'
      }
      badge={
        <span
          className={`size-1.5 rounded-full ${cut.enabled ? 'bg-vector-500' : 'bg-ink-600'}`}
          aria-hidden="true"
        />
      }
    >
      <div className="flex items-center justify-between gap-3">
        <div className="setting-copy">
          <p className="text-xs font-medium leading-snug text-ink-200">Cut paths</p>
          <p className="text-[11px] leading-relaxed text-ink-500">
            Enable the cut paths chosen for individual items
          </p>
        </div>
        <Toggle
          label="Enable cut paths"
          checked={cut.enabled}
          onChange={(enabled) => setCut({ enabled })}
        />
      </div>

      {art ? (
        <label className="block space-y-1 text-xs font-medium text-ink-200">
          <span>Cut selected artwork</span>
          <select
            className="min-h-10 w-full rounded-lg bg-pastel-rose px-2 text-sm"
            value={art.cut}
            onChange={(event) => {
              const mode =
                event.target.value === 'outline'
                  ? 'outline'
                  : event.target.value === 'frame'
                    ? 'frame'
                    : event.target.value === 'sticker'
                      ? 'sticker'
                      : 'none'
              setOperation(art.id, { cut: mode })
            }}
          >
            <option value="none">Do not cut</option>
            <option value="outline">Trace the artwork</option>
            <option value="frame">Cut a rectangle around it</option>
            <option value="sticker">Sticker outline (outside only)</option>
          </select>
        </label>
      ) : (
        <Note>Select an image or text on the bed to choose where to cut.</Note>
      )}

      {cutShapes.length > 0 && (
        <ul aria-label="Drawn cut shapes" className="space-y-1">
          {cutShapes.map((shape, index) => (
            <li
              key={shape.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-ink-850 px-2 py-1 text-xs"
            >
              <span>
                {CUT_TOOLS[shape.tool]} {index + 1}
              </span>
              <button
                type="button"
                onClick={() => removeCutShape(shape.id)}
                aria-label={'Remove cut shape ' + (index + 1)}
                className="min-h-9 rounded px-2 text-danger-500 hover:bg-pastel-rose"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      {cut.enabled && (
        <>
          {hasOutline && (
            <Field label="Threshold" hint={`${cut.threshold} / 255`}>
              <Slider
                ariaLabel="Cut threshold"
                value={cut.threshold}
                onChange={(threshold) => setCut({ threshold })}
                min={0}
                max={255}
              />
              <div className="mt-1 h-1.5 rounded-full bg-gradient-to-r from-white via-neutral-400 to-black ring-1 ring-ink-700" />
              <p className="mt-1 text-[11px] leading-relaxed text-ink-500">
                Pixels darker than this become cut contours.
              </p>
            </Field>
          )}
          {hasSticker && (
            <Field label="Sticker margin" hint="Outside the artwork">
              <NumberInput
                ariaLabel="Sticker margin"
                value={cut.stickerMarginMm ?? 1}
                min={0}
                max={10}
                step={0.1}
                unit="mm"
                onChange={(stickerMarginMm) => setCut({ stickerMarginMm })}
              />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Field label="Passes">
              <NumberInput
                ariaLabel="Cut passes"
                value={cut.passes}
                onChange={(passes) => setCut({ passes })}
                min={1}
                max={20}
                step={1}
              />
            </Field>
            <Field label="Simplify">
              <NumberInput
                ariaLabel="Path simplification"
                value={cut.simplifyMm}
                onChange={(simplifyMm) => setCut({ simplifyMm })}
                min={0}
                max={1}
                step={0.01}
                unit="mm"
              />
            </Field>
          </div>

          <Field label="Power">
            <Slider
              ariaLabel="Cut power"
              value={cut.powerPct}
              onChange={(powerPct) => setCut({ powerPct })}
              min={0}
              max={100}
              unit="%"
            />
          </Field>

          <Field label="Feed rate">
            <NumberInput
              ariaLabel="Cut feed rate"
              value={cut.feedMmMin}
              onChange={(feedMmMin) => setCut({ feedMmMin })}
              min={50}
              max={6000}
              step={50}
              unit="mm/min"
            />
          </Field>

          <Field label="Z hop between contours" hint={cut.liftZMm > 0 ? undefined : 'disabled'}>
            <NumberInput
              ariaLabel="Z hop height"
              value={cut.liftZMm}
              onChange={(liftZMm) => setCut({ liftZMm })}
              min={0}
              max={10}
              step={0.5}
              unit="mm"
            />
          </Field>

          {cut.liftZMm > 0 && focusZMm <= 0 && (
            <Note tone="warn">
              Z hop needs a focus height. Set Focus Z in the Machine panel, or hops are skipped.
            </Note>
          )}

          {cut.enabled && (
            <Note
              tone={hasSource && !slicing && stats && stats.cutContours === 0 ? 'warn' : 'info'}
            >
              {!hasSource
                ? 'Add artwork to trace cut paths.'
                : slicing
                  ? 'Tracing cut contours…'
                  : !stats
                    ? 'Contours update after the next slice.'
                    : stats.cutContours > 0
                      ? `${stats.cutContours.toLocaleString()} contours · ${stats.cutPoints.toLocaleString()} points · ${Math.round(
                          stats.cutLengthMm,
                        ).toLocaleString()} mm across ${cut.passes} pass${
                          cut.passes === 1 ? '' : 'es'
                        }.`
                      : 'No contours at this threshold. Raise it to include more of the artwork.'}
            </Note>
          )}

          <Note>
            Passes run one after another. Air assist and a focus test are strongly recommended
            before cutting.
          </Note>
        </>
      )}
    </Section>
  )
}
