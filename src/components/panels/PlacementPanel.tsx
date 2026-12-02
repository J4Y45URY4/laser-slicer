import type { Anchor, RotationDeg } from '@/lib/types'
import { placementOverflow, resolvePlacement } from '@/lib/placement'
import { useSlicerStore } from '@/store/useSlicerStore'
import { Field } from '../ui/Field'
import { Note } from '../ui/Note'
import { NumberInput } from '../ui/NumberInput'
import { Section } from '../ui/Section'
import { Segmented, type SegmentedOption } from '../ui/Segmented'

const ANCHORS: ReadonlyArray<SegmentedOption<Anchor>> = [
  { value: 'center', label: 'Centre' },
  { value: 'front-left', label: 'Front-left' },
]

const ROTATIONS: ReadonlyArray<SegmentedOption<RotationDeg>> = [
  { value: 0, label: '0°' },
  { value: 90, label: '90°' },
  { value: 180, label: '180°' },
  { value: 270, label: '270°' },
]

export function PlacementPanel() {
  const settings = useSlicerStore((state) => state.settings)
  const image = useSlicerStore((state) => state.image)
  const setPlacement = useSlicerStore((state) => state.setPlacement)

  const rect = resolvePlacement(settings.bed, settings.placement, image)
  const overflow = placementOverflow(rect, settings.bed)

  const overflowParts: string[] = []
  if (overflow) {
    if (overflow.left > 0) overflowParts.push(`left ${overflow.left.toFixed(1)} mm`)
    if (overflow.right > 0) overflowParts.push(`right ${overflow.right.toFixed(1)} mm`)
    if (overflow.bottom > 0) overflowParts.push(`front ${overflow.bottom.toFixed(1)} mm`)
    if (overflow.top > 0) overflowParts.push(`back ${overflow.top.toFixed(1)} mm`)
  }

  return (
    <Section
      step={2}
      title="Placement"
      subtitle={
        image
          ? `${image.width} × ${image.height} px source`
          : 'Import an image to position it on the bed'
      }
    >
      {!image && <Note>These values become the placement used as soon as an image is loaded.</Note>}

      <Field
        label="Width on bed"
        hint={rect ? `${rect.widthMm.toFixed(1)} × ${rect.heightMm.toFixed(1)} mm` : '—'}
      >
        <NumberInput
          ariaLabel="Image width on the bed"
          value={settings.placement.widthMm}
          onChange={(widthMm) => setPlacement({ widthMm })}
          min={5}
          max={settings.bed.widthMm * 2}
          step={1}
          unit="mm"
        />
      </Field>

      <div className="grid grid-cols-2 gap-2">
        <Field label="Offset X">
          <NumberInput
            ariaLabel="Horizontal offset"
            value={settings.placement.offsetXMm}
            onChange={(offsetXMm) => setPlacement({ offsetXMm })}
            min={-500}
            max={500}
            step={1}
            unit="mm"
          />
        </Field>
        <Field label="Offset Y">
          <NumberInput
            ariaLabel="Vertical offset"
            value={settings.placement.offsetYMm}
            onChange={(offsetYMm) => setPlacement({ offsetYMm })}
            min={-500}
            max={500}
            step={1}
            unit="mm"
          />
        </Field>
      </div>

      <Field label="Anchor">
        <Segmented
          label="Placement anchor"
          value={settings.placement.anchor}
          options={ANCHORS}
          onChange={(anchor) => setPlacement({ anchor })}
        />
      </Field>

      <Field label="Rotation">
        <Segmented
          label="Image rotation"
          value={settings.placement.rotationDeg}
          options={ROTATIONS}
          onChange={(rotationDeg) => setPlacement({ rotationDeg })}
        />
      </Field>

      {overflow && (
        <Note tone="warn">
          Outside the {settings.bed.widthMm} × {settings.bed.heightMm} mm bed —{' '}
          {overflowParts.join(', ')}.
        </Note>
      )}
    </Section>
  )
}
