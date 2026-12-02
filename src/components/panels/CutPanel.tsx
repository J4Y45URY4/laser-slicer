import { useSlicerStore } from '@/store/useSlicerStore'
import { Field } from '../ui/Field'
import { Note } from '../ui/Note'
import { NumberInput } from '../ui/NumberInput'
import { Section } from '../ui/Section'
import { Slider } from '../ui/Slider'
import { Toggle } from '../ui/Toggle'

export function CutPanel() {
  const cut = useSlicerStore((state) => state.settings.cut)
  const setCut = useSlicerStore((state) => state.setCut)

  return (
    <Section
      step={4}
      title="Cut"
      subtitle={
        cut.enabled ? `Threshold ${cut.threshold} · ${cut.passes} passes` : 'Path tracing off'
      }
      badge={
        <span
          className={`size-1.5 rounded-full ${cut.enabled ? 'bg-vector-500' : 'bg-ink-600'}`}
          aria-hidden="true"
        />
      }
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[12px] text-ink-200">Cut paths</p>
          <p className="text-[10px] text-ink-500">Trace dark regions into vector passes</p>
        </div>
        <Toggle
          label="Enable cut paths"
          checked={cut.enabled}
          onChange={(enabled) => setCut({ enabled })}
        />
      </div>

      {!cut.enabled && (
        <Note>Cutting is off. Enable it to trace a threshold mask and add cut passes.</Note>
      )}

      <Field label="Threshold" hint={`${cut.threshold} / 255`}>
        <Slider
          ariaLabel="Cut threshold"
          value={cut.threshold}
          onChange={(threshold) => setCut({ threshold })}
          min={0}
          max={255}
        />
        <div className="mt-1 h-1.5 rounded-full bg-gradient-to-r from-white via-ink-400 to-ink-950 ring-1 ring-white/5" />
        <p className="mt-1 text-[10px] text-ink-500">
          Pixels darker than this become cut contours.
        </p>
      </Field>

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

      <Note>
        Passes run one after another. Air assist and a focus test are strongly recommended before
        cutting.
      </Note>
    </Section>
  )
}
