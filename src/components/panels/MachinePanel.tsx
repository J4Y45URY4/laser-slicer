import { TOGGLE_SECONDS } from '@/lib/estimate'
import { BED_PRESETS, FLAVOR_INFO } from '@/lib/defaults'
import type { Flavor, LaserTrigger } from '@/lib/types'
import { useSlicerStore } from '@/store/useSlicerStore'
import { Field } from '../ui/Field'
import { Note } from '../ui/Note'
import { NumberInput } from '../ui/NumberInput'
import { Section } from '../ui/Section'
import { Segmented, type SegmentedOption } from '../ui/Segmented'
import { Slider } from '../ui/Slider'
import { Toggle } from '../ui/Toggle'

const FLAVORS: ReadonlyArray<SegmentedOption<Flavor>> = (
  ['fan', 'laser', 'grbl', 'rrf'] as const
).map((flavor) => ({
  value: flavor,
  label: FLAVOR_INFO[flavor].short,
  hint: FLAVOR_INFO[flavor].blurb,
}))

const TRIGGERS: ReadonlyArray<SegmentedOption<LaserTrigger>> = [
  { value: 'M3', label: 'M3 constant' },
  { value: 'M4', label: 'M4 dynamic' },
]

export function MachinePanel() {
  const bed = useSlicerStore((state) => state.settings.bed)
  const machine = useSlicerStore((state) => state.settings.machine)
  const setBed = useSlicerStore((state) => state.setBed)
  const setMachine = useSlicerStore((state) => state.setMachine)

  const flavorInfo = FLAVOR_INFO[machine.flavor]
  const isFan = machine.flavor === 'fan'
  const isRrf = machine.flavor === 'rrf'

  return (
    <Section step={5} title="Machine settings" defaultOpen={false} subtitle={flavorInfo.label}>
      <Field label="Bed preset">
        <div className="grid grid-cols-3 gap-1.5">
          {BED_PRESETS.map((preset) => {
            const active = bed.widthMm === preset.widthMm && bed.heightMm === preset.heightMm
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setBed({ widthMm: preset.widthMm, heightMm: preset.heightMm })}
                className={`rounded-md px-1.5 py-1.5 text-center text-[10px] font-medium leading-tight transition ${
                  active
                    ? 'bg-laser-500/15 text-laser-400 ring-1 ring-laser-500/40'
                    : 'bg-ink-850 text-ink-300 ring-1 ring-ink-700 hover:bg-ink-800'
                }`}
              >
                {preset.label}
                <span className="mt-0.5 block font-mono text-[9px] text-ink-500">
                  {preset.widthMm}×{preset.heightMm}
                </span>
              </button>
            )
          })}
        </div>
      </Field>

      <Field label="Output flavor">
        <Segmented
          label="G-code flavor"
          value={machine.flavor}
          options={FLAVORS}
          onChange={(flavor) =>
            setMachine({
              flavor,
              sMax: FLAVOR_INFO[flavor].sMax,
              ...(flavor === 'rrf' ? { homeXY: false, homeZ: false, moveToFocusZ: false } : {}),
            })
          }
        />
      </Field>

      <Note tone={isFan ? 'info' : 'warn'}>
        {flavorInfo.blurb}
        {isFan
          ? ' Make sure the laser control wire is on the fan connector and the fan itself is unplugged.'
          : ''}
      </Note>

      {isRrf && (
        <div className="space-y-3">
          <label className="grid gap-1 text-xs font-medium text-ink-300">
            <span>RepRapFirmware laser pin</span>
            <input
              className="min-h-10 rounded-lg border border-ink-700 bg-white px-2 font-mono text-sm"
              value={machine.rrfLaserPin ?? ''}
              placeholder="Pin from your known-good M452 command"
              maxLength={40}
              spellCheck={false}
              onChange={(event) => setMachine({ rrfLaserPin: event.target.value })}
            />
          </label>
          <Field label="Laser PWM frequency">
            <NumberInput
              ariaLabel="Laser PWM frequency"
              value={machine.rrfPwmHz ?? 1000}
              onChange={(rrfPwmHz) => setMachine({ rrfPwmHz })}
              min={1}
              max={20000}
              unit="Hz"
            />
          </Field>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Field label="S-max" hint="0–255 / 1000">
          <NumberInput
            ariaLabel="Maximum S value"
            value={machine.sMax}
            onChange={(sMax) => setMachine({ sMax })}
            min={1}
            max={65535}
            step={1}
          />
        </Field>
        <Field label="Max feed">
          <NumberInput
            ariaLabel="Maximum feed rate"
            value={machine.maxFeedMmMin}
            onChange={(maxFeedMmMin) => setMachine({ maxFeedMmMin })}
            min={100}
            max={12000}
            step={100}
            unit="mm/min"
          />
        </Field>
      </div>

      <Field label="Power scale" hint={`${machine.powerScale}%`}>
        <Slider
          ariaLabel="Global power scale"
          value={machine.powerScale}
          onChange={(powerScale) => setMachine({ powerScale })}
          min={10}
          max={100}
          unit="%"
        />
      </Field>

      <Field label="Travel feed">
        <NumberInput
          ariaLabel="Travel feed rate"
          value={machine.travelFeedMmMin}
          onChange={(travelFeedMmMin) => setMachine({ travelFeedMmMin })}
          min={500}
          max={12000}
          step={100}
          unit="mm/min"
        />
      </Field>

      <div className="space-y-2 border-t border-ink-700 pt-3">
        <div className="flex items-center justify-between gap-3">
          <div className="setting-copy">
            <p className="text-xs leading-snug text-ink-300">Home X / Y</p>
            <p className="text-[11px] leading-relaxed text-ink-500">Run G28 X Y before the job</p>
          </div>
          <Toggle
            label="Home X and Y before the job"
            checked={machine.homeXY}
            onChange={(homeXY) => setMachine({ homeXY })}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="setting-copy">
            <p className="text-xs leading-snug text-ink-300">Home Z</p>
            <p className="text-[11px] leading-relaxed text-ink-500">
              Off by default for fixed-focus lasers
            </p>
          </div>
          <Toggle
            label="Home Z before the job"
            checked={machine.homeZ}
            onChange={(homeZ) => setMachine({ homeZ })}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="setting-copy">
            <p className="text-xs leading-snug text-ink-300">Move to focus Z</p>
            <p className="text-[11px] leading-relaxed text-ink-500">
              Emit one G1 Z move before burning
            </p>
          </div>
          <Toggle
            label="Move Z to the focus height before the job"
            checked={machine.moveToFocusZ}
            onChange={(moveToFocusZ) => setMachine({ moveToFocusZ })}
          />
        </div>
      </div>

      {machine.homeZ && (
        <Note tone="danger">
          Z homing can drive the bed into a carriage-mounted laser module. Only enable this if your
          machine is physically set up for it.
        </Note>
      )}

      {machine.moveToFocusZ &&
        (machine.focusZMm > 0 ? (
          <Note tone="warn">
            G-code will emit <span className="font-mono">G1 Z{machine.focusZMm.toFixed(1)}</span>{' '}
            before the first burn. Confirm the head is clear of clamps and the focus height is
            valid.
          </Note>
        ) : (
          <Note tone="danger">
            Focus Z is 0, so no Z move will be emitted. Set a height above 0 if you want the head to
            move before burning.
          </Note>
        ))}

      {!machine.homeZ && !machine.moveToFocusZ && (
        <Note>
          Z is left alone; set the focus height manually and keep it fixed for the whole job.
        </Note>
      )}

      <Field label="Laser toggle delay">
        <NumberInput
          ariaLabel="Laser toggle delay"
          value={machine.toggleDelaySeconds ?? TOGGLE_SECONDS}
          onChange={(toggleDelaySeconds) => setMachine({ toggleDelaySeconds })}
          min={0}
          max={5}
          step={0.01}
          unit="s"
        />
      </Field>
      <Field label="Focus Z" hint="laser focus height">
        <NumberInput
          ariaLabel="Laser focus Z height"
          value={machine.focusZMm}
          onChange={(focusZMm) => setMachine({ focusZMm })}
          min={0}
          max={200}
          step={0.1}
          unit="mm"
        />
      </Field>

      {!isFan && !isRrf && (
        <Field label="Laser trigger">
          <Segmented
            label="Laser trigger command"
            value={machine.laserMode}
            options={TRIGGERS}
            onChange={(laserMode) => setMachine({ laserMode })}
          />
        </Field>
      )}
    </Section>
  )
}
