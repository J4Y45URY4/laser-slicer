import { useRef, type PointerEvent, type RefObject } from 'react'
import { normalizeRotation } from '@/lib/placement'
import type { BedSettings, Placement, PlacementRect } from '@/lib/types'
import { useSlicerStore } from '@/store/useSlicerStore'
import { bedToScreen, type BedView } from './render'

const CORNERS = [
  { x: -1, y: 1, label: 'top left', position: 'left-0 top-0 cursor-nwse-resize' },
  { x: 1, y: 1, label: 'top right', position: 'left-full top-0 cursor-nesw-resize' },
  { x: -1, y: -1, label: 'bottom left', position: 'left-0 top-full cursor-nesw-resize' },
  { x: 1, y: -1, label: 'bottom right', position: 'left-full top-full cursor-nwse-resize' },
]

interface Props {
  rect: PlacementRect
  view: BedView
  bed: BedSettings
  placement: Placement
  onRotatePreview: (angle: number | null) => void
  onPreview: (rect: PlacementRect | null) => void
  onCommit: (placement: Partial<Placement>) => void
  label: string
  selected: boolean
  onSelect: () => void
  onDeselect: () => void
  onEdit?: () => void
}

export function ArtworkBedControls({
  rect,
  view,
  bed,
  placement,
  onPreview,
  onRotatePreview,
  onCommit,
  onEdit,
  label,
  selected,
  onSelect,
  onDeselect,
}: Props) {
  const drag = useRef<{
    pointer: number
    x: number
    y: number
    rect: PlacementRect
    corner?: (typeof CORNERS)[number]
  } | null>(null)

  const rotation = useRef<{
    pointer: number
    x: number
    y: number
    angle: number
    start: number
  } | null>(null)
  const [left, top] = bedToScreen(view, bed.heightMm, rect.x0, rect.y0 + rect.heightMm)
  const width = rect.widthMm * view.scale
  const height = rect.heightMm * view.scale

  function begin(event: PointerEvent<HTMLButtonElement>, corner?: (typeof CORNERS)[number]) {
    if (event.button !== 0 || drag.current) return
    onSelect()
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, rect, corner }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function geometry(event: PointerEvent<HTMLButtonElement>) {
    const start = drag.current
    if (!start || event.pointerId !== start.pointer) return null
    const dx = (event.clientX - start.x) / view.scale
    const dy = (start.y - event.clientY) / view.scale
    const original = start.rect
    const corner = start.corner
    if (!corner) {
      return { ...original, x0: original.x0 + dx, y0: original.y0 + dy }
    }

    // Project the pointer onto the diagonal so the opposite corner stays fixed.
    const vx = corner.x * original.widthMm
    const vy = corner.y * original.heightMm
    const factor = 1 + (dx * vx + dy * vy) / (vx * vx + vy * vy)
    const sourceWidth = placement.widthMm
    const scale = Math.min((bed.widthMm * 2) / sourceWidth, Math.max(5 / sourceWidth, factor))
    const widthMm = original.widthMm * scale
    const heightMm = original.heightMm * scale
    return {
      x0: original.x0 + (corner.x < 0 ? original.widthMm - widthMm : 0),
      y0: original.y0 + (corner.y < 0 ? original.heightMm - heightMm : 0),
      widthMm,
      heightMm,
    }
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const next = geometry(event)
    if (next) onPreview(next)
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    const next = geometry(event)
    if (!next) return
    const original = drag.current?.rect
    drag.current = null
    if (
      original &&
      next.x0 === original.x0 &&
      next.y0 === original.y0 &&
      next.widthMm === original.widthMm &&
      next.heightMm === original.heightMm
    ) {
      onPreview(null)
      return
    }
    onPreview(next)
    const centered = placement.anchor === 'center'
    onCommit({
      widthMm: (placement.widthMm * next.widthMm) / (original?.widthMm ?? rect.widthMm),
      offsetXMm: next.x0 - (centered ? (bed.widthMm - next.widthMm) / 2 : 0),
      offsetYMm: next.y0 - (centered ? (bed.heightMm - next.heightMm) / 2 : 0),
    })
  }

  function cancel(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.pointer !== event.pointerId) return
    drag.current = null
    onPreview(null)
  }

  function beginRotation(event: PointerEvent<HTMLButtonElement>) {
    const box = event.currentTarget.parentElement?.getBoundingClientRect()
    if (!box || event.button !== 0 || rotation.current) return
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    rotation.current = {
      pointer: event.pointerId,
      x,
      y,
      angle: placement.rotationDeg,
      start: Math.atan2(event.clientY - y, event.clientX - x),
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function rotatedAngle(event: PointerEvent<HTMLButtonElement>) {
    const start = rotation.current
    if (!start || start.pointer !== event.pointerId) return null
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5) return null
    const pointerAngle = Math.atan2(event.clientY - start.y, event.clientX - start.x)
    const angle = start.angle + ((pointerAngle - start.start) * 180) / Math.PI
    const step = event.shiftKey ? 15 : 0.1
    return normalizeRotation(
      step === 15 ? Math.round(angle / step) * step : Math.round(angle * 10) / 10,
    )
  }

  function cancelRotation(event: PointerEvent<HTMLButtonElement>) {
    if (rotation.current?.pointer !== event.pointerId) return
    rotation.current = null
    onRotatePreview(null)
  }

  return (
    <>
      <div className={selected ? 'absolute z-10' : 'absolute'} style={{ left, top, width, height }}>
        <button
          type="button"
          aria-label={'Select or move ' + label}
          aria-pressed={selected}
          title={onEdit ? 'Drag to move. Double-click to edit text.' : 'Drag to move artwork.'}
          onFocus={() => onSelect()}
          onPointerDown={(event) => begin(event)}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          onDoubleClick={onEdit}
          onClick={(event) => {
            if (event.detail === 0) onEdit?.()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              onDeselect()
              return
            }
            const step = event.shiftKey ? 10 : 1
            const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
            const dy = event.key === 'ArrowDown' ? -step : event.key === 'ArrowUp' ? step : 0
            if (dx || dy) {
              event.preventDefault()
              onCommit({ offsetXMm: placement.offsetXMm + dx, offsetYMm: placement.offsetYMm + dy })
            }
          }}
          className={
            'absolute inset-0 touch-none cursor-move rounded-sm ' +
            (selected ? 'ring-2 ring-laser-500' : 'hover:ring-2 hover:ring-laser-500/50')
          }
        />
        {selected && (
          <button
            type="button"
            aria-label="Rotate artwork"
            title="Drag to rotate. Hold Shift to snap to 15-degree steps."
            className="absolute left-1/2 -top-8 grid size-8 -translate-x-1/2 touch-none cursor-grab place-items-center rounded-full border border-laser-500 bg-white font-mono text-lg text-laser-600 shadow-sm active:cursor-grabbing"
            onPointerDown={beginRotation}
            onPointerMove={(event) => {
              const angle = rotatedAngle(event)
              if (angle !== null) onRotatePreview(angle)
            }}
            onPointerUp={(event) => {
              const angle = rotatedAngle(event)
              const original = rotation.current?.angle
              cancelRotation(event)
              if (angle !== null && angle !== original) onCommit({ rotationDeg: angle })
            }}
            onPointerCancel={cancelRotation}
            onLostPointerCapture={cancelRotation}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
              event.preventDefault()
              const step = event.shiftKey ? 15 : 1
              onCommit({
                rotationDeg: placement.rotationDeg + (event.key === 'ArrowLeft' ? -step : step),
              })
            }}
          >
            <span aria-hidden="true">↻</span>
          </button>
        )}
        {selected &&
          CORNERS.map((corner) => (
            <button
              key={corner.label}
              type="button"
              aria-label={'Resize artwork from ' + corner.label}
              title={'Resize from ' + corner.label}
              onPointerDown={(event) => begin(event, corner)}
              onPointerMove={move}
              onPointerUp={finish}
              onPointerCancel={cancel}
              onLostPointerCapture={cancel}
              onKeyDown={(event) => {
                if (event.key !== '+' && event.key !== '=' && event.key !== '-') return
                event.preventDefault()
                const step = event.key === '-' ? -1 : 1
                onCommit({
                  widthMm: Math.min(bed.widthMm * 2, Math.max(5, placement.widthMm + step)),
                })
              }}
              className={
                'group absolute grid size-7 -translate-1/2 touch-none place-items-center rounded ' +
                corner.position
              }
            >
              <span
                aria-hidden="true"
                className="size-3 rounded-sm border-2 border-laser-500 bg-white shadow-sm group-hover:bg-laser-500"
              />
            </button>
          ))}
      </div>
      {selected && (
        <div className="absolute bottom-3 right-3 z-20 flex items-center gap-2">
          <span className="rounded-md bg-white/95 px-2 py-1 font-mono text-[10px] ring-1 ring-ink-700">
            {rect.widthMm.toFixed(1)} × {rect.heightMm.toFixed(1)} mm ·{' '}
            {placement.rotationDeg.toFixed(1)}°
          </span>
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="min-h-9 rounded-lg bg-laser-500 px-3 text-xs font-semibold text-white"
            >
              Edit text
            </button>
          )}
        </div>
      )}
    </>
  )
}

export function EditBedText({
  dialog,
  artworkId,
}: {
  dialog: RefObject<HTMLDialogElement | null>
  artworkId: string | null
}) {
  const setText = useSlicerStore((state) => state.setText)
  return (
    <dialog
      ref={dialog}
      className="m-auto w-[min(26rem,calc(100%_-_2rem))] rounded-2xl bg-white p-5 text-ink-100 shadow-xl backdrop:bg-ink-100/35"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const content = new FormData(event.currentTarget).get('text')
          if (artworkId && typeof content === 'string') setText({ content }, artworkId)
          dialog.current?.close()
        }}
      >
        <label className="block">
          <span className="workshop-heading block text-3xl">Edit text</span>
          <textarea
            name="text"
            rows={4}
            maxLength={500}
            aria-label="Text on bed"
            className="mt-2 w-full rounded-lg bg-ink-850 p-3 text-sm ring-1 ring-ink-700"
          />
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="min-h-10 rounded-lg bg-ink-850 px-4 text-sm"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-10 rounded-lg bg-laser-500 px-4 text-sm font-semibold text-white"
          >
            Apply
          </button>
        </div>
      </form>
    </dialog>
  )
}
