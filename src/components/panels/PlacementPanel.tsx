import { useSliceRuntimeStore } from '@/store/useSliceRuntimeStore'
import type { Anchor } from '@/lib/types'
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

export function PlacementPanel() {
  const settings = useSlicerStore((state) => state.settings)
  const selected = useSlicerStore((state) =>
    state.artwork.find((art) => art.id === state.selectedId),
  )
  const size = useSliceRuntimeStore(
    (state) => state.layers.find((layer) => layer.id === selected?.id)?.size,
  )
  const setPlacement = useSlicerStore((state) => state.setPlacement)
  const placement = selected?.placement ?? settings.placement
  const rect = resolvePlacement(
    settings.bed,
    placement,
    selected?.kind === 'image' ? selected.image : (size ?? null),
  )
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
      title="Size & position"
      defaultOpen={false}
      subtitle={selected ? 'Adjust the selected artwork' : 'Select artwork on the bed'}
    >
      {!selected && <Note>Select an image or text to adjust its placement.</Note>}
      {selected && (
        <>
          <Field
            label="Width on bed"
            hint={rect ? `${rect.widthMm.toFixed(1)} × ${rect.heightMm.toFixed(1)} mm` : '—'}
          >
            <NumberInput
              ariaLabel="Source width on the bed"
              value={placement.widthMm}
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
                value={placement.offsetXMm}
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
                value={placement.offsetYMm}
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
              value={placement.anchor}
              options={ANCHORS}
              onChange={(anchor) => setPlacement({ anchor })}
            />
          </Field>

          <Field label="Rotation" hint="Clockwise">
            <NumberInput
              ariaLabel="Artwork rotation"
              value={placement.rotationDeg}
              onChange={(rotationDeg) => setPlacement({ rotationDeg })}
              min={0}
              max={360}
              step={0.1}
              unit="°"
            />
          </Field>

          {overflow && (
            <Note tone="warn">
              Outside the {settings.bed.widthMm} × {settings.bed.heightMm} mm bed —{' '}
              {overflowParts.join(', ')}.
            </Note>
          )}
        </>
      )}
    </Section>
  )
}
