import { flattenCut, type DrawTool } from '@/lib/drawnCut'
import { CutDrawing } from './CutDrawing'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { placementOverflow, resolvePlacement, rotatePlacement } from '@/lib/placement'
import type { Placement, PlacementRect } from '@/lib/types'
import { artworkName } from '@/source/artwork'
import { useSlicerStore } from '@/store/useSlicerStore'
import { useSliceRuntimeStore } from '@/store/useSliceRuntimeStore'
import { computeBedView, drawBedScene } from './render'
import { EditBedText, ArtworkBedControls } from './ArtworkBedControls'
import { ToolpathPlayer } from './ToolpathPlayer'

export function PreviewStage({
  onBrowse,
  onAddText,
  drawTool,
  onCancelDraw,
}: {
  onBrowse: () => void
  onAddText: () => void
  drawTool: DrawTool | null
  onCancelDraw: () => void
}) {
  const cutShapes = useSlicerStore((state) => state.cutShapes)
  const addCutShape = useSlicerStore((state) => state.addCutShape)
  const cutEnabled = useSlicerStore((state) => state.settings.cut.enabled)
  const artwork = useSlicerStore((state) => state.artwork)
  const selectedId = useSlicerStore((state) => state.selectedId)
  const selectArtwork = useSlicerStore((state) => state.selectArtwork)
  const setPlacement = useSlicerStore((state) => state.setPlacement)
  const loadImage = useSlicerStore((state) => state.loadImage)
  const bed = useSlicerStore((state) => state.settings.bed)
  const layers = useSliceRuntimeStore((state) => state.layers)
  const timeline = useSliceRuntimeStore((state) => state.timeline)
  const [simulationOpen, setSimulationOpen] = useState(false)
  const status = useSliceRuntimeStore((state) => state.status)
  const error = useSliceRuntimeStore((state) => state.error)
  const imageError = useSlicerStore((state) => state.imageError)
  const dialog = useRef<HTMLDialogElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [draft, setDraft] = useState<{ id: string; rect: PlacementRect } | null>(null)
  const [rotationDraft, setRotationDraft] = useState<{ id: string; angle: number } | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [dropping, setDropping] = useState(false)
  const view = computeBedView(size.width, size.height, bed.widthMm, bed.heightMm)

  const previews = useMemo(
    () =>
      new Map(
        layers.map((layer) => {
          let raster: HTMLCanvasElement | null = null
          if (layer.raster) {
            raster = document.createElement('canvas')
            raster.width = layer.raster.width
            raster.height = layer.raster.height
            raster.getContext('2d')?.putImageData(layer.raster, 0, 0)
          }
          return [layer.id, { ...layer, raster }] as const
        }),
      ),
    [layers],
  )

  const drawnContours = useMemo(
    () => (cutEnabled ? cutShapes.map((shape) => flattenCut(shape.points)) : []),
    [cutEnabled, cutShapes],
  )
  const objects = artwork.flatMap((art) => {
    const layer = previews.get(art.id)
    const sourceSize = art.kind === 'image' ? art.image : layer?.size
    const placement =
      rotationDraft?.id === art.id
        ? rotatePlacement(art.placement, sourceSize ?? null, rotationDraft.angle)
        : art.placement
    const rect =
      draft?.id === art.id ? draft.rect : resolvePlacement(bed, placement, sourceSize ?? null)
    if (!rect) return []
    return [{ art, rect, placement, layer }]
  })

  useLayoutEffect(() => {
    const element = wrapRef.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { width, height } = entry.contentRect
      setSize({ width, height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || size.width < 4 || size.height < 4) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const width = Math.round(size.width * dpr)
    const height = Math.round(size.height * dpr)
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawBedScene(ctx, size.width, size.height, {
      bedWidthMm: bed.widthMm,
      bedHeightMm: bed.heightMm,
      drawnContours,
      artwork: objects.map(({ art, rect, placement, layer }) => {
        const angleDelta = layer ? placement.rotationDeg - layer.placement.rotationDeg : 0
        const sourceScale = layer ? placement.widthMm / layer.placement.widthMm : 1
        return {
          rect,
          selected: !drawTool && !simulationOpen && art.id === selectedId,
          overflow: !!placementOverflow(rect, bed),
          raster: art.engrave ? layer?.raster : null,
          contours: art.cut !== 'none' ? layer?.contours : undefined,
          contourSource: layer?.rect,
          rotationPreview:
            layer && angleDelta % 360 !== 0
              ? {
                  angle: angleDelta,
                  widthMm: layer.rect.widthMm * sourceScale,
                  heightMm: layer.rect.heightMm * sourceScale,
                }
              : undefined,
        }
      }),
    })
  })

  function editText(id: string) {
    const art = artwork.find((item) => item.id === id)
    const editor = dialog.current
    const input = editor?.querySelector('textarea')
    if (art?.kind !== 'text' || !editor || !input) return
    setEditingId(id)
    input.value = art.text.content
    editor.showModal()
    input.focus()
    input.select()
  }

  return (
    <div
      ref={wrapRef}
      className={
        'relative h-full w-full overflow-hidden rounded-b-2xl border bg-white ' +
        (dropping ? 'border-laser-500 ring-2 ring-laser-500' : 'border-ink-700')
      }
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setDropping(true)
      }}
      onDragLeave={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        )
          setDropping(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setDropping(false)
        const rect = event.currentTarget.getBoundingClientRect()
        const x =
          (event.clientX - rect.left - event.currentTarget.clientLeft - view.originX) / view.scale
        const y =
          bed.heightMm -
          (event.clientY - rect.top - event.currentTarget.clientTop - view.originY) / view.scale
        Array.from(event.dataTransfer.files).forEach((file, index) =>
          loadImage(file, { x: x + index * 8, y: y - index * 8 }),
        )
      }}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
        onPointerDown={() => selectArtwork(null)}
      />
      {!drawTool &&
        !simulationOpen &&
        objects.map(({ art, rect, placement }) => (
          <ArtworkBedControls
            key={art.id}
            rect={rect}
            view={view}
            bed={bed}
            placement={placement}
            onRotatePreview={(angle) =>
              setRotationDraft(angle === null ? null : { id: art.id, angle })
            }
            label={artworkName(art)}
            selected={art.id === selectedId}
            onSelect={() => selectArtwork(art.id)}
            onDeselect={() => selectArtwork(null)}
            onPreview={(next) => setDraft(next ? { id: art.id, rect: next } : null)}
            onCommit={(placement: Partial<Placement>) => {
              setPlacement(placement, art.id)
              setDraft(null)
            }}
            onEdit={art.kind === 'text' ? () => editText(art.id) : undefined}
          />
        ))}
      {drawTool && !simulationOpen && (
        <>
          <CutDrawing
            key={drawTool}
            tool={drawTool}
            view={view}
            bed={bed}
            onDraw={addCutShape}
            onCancel={onCancelDraw}
          />
          <p className="pointer-events-none absolute bottom-3 left-3 z-20 rounded-lg bg-white px-3 py-2 text-xs text-vector-500">
            {drawTool === 'freehand'
              ? 'Drag a freehand outline. Release to close it.'
              : 'Drag on the grid to size the cut shape.'}
          </p>
        </>
      )}
      {simulationOpen && timeline ? (
        <ToolpathPlayer
          timeline={timeline}
          view={view}
          bedHeightMm={bed.heightMm}
          onClose={() => setSimulationOpen(false)}
        />
      ) : !drawTool || simulationOpen ? (
        <button
          type="button"
          disabled={!timeline && !simulationOpen}
          className="absolute bottom-3 left-3 z-20 min-h-10 rounded-xl bg-laser-500 px-3 text-xs font-semibold text-white shadow-sm hover:bg-laser-400 disabled:bg-ink-800 disabled:text-ink-500"
          onClick={() => setSimulationOpen(!simulationOpen)}
        >
          {simulationOpen ? 'Close simulation' : 'Simulate toolpath'}
        </button>
      ) : null}
      <EditBedText dialog={dialog} artworkId={editingId} />
      <div
        role="status"
        className="pointer-events-none absolute right-3 top-3 max-w-[85%] rounded-full bg-white/95 px-3 py-1 text-xs text-ink-300 ring-1 ring-ink-700"
      >
        {error ||
          imageError ||
          (status === 'ready'
            ? 'Preview ready'
            : status === 'slicing'
              ? 'Updating preview'
              : 'Waiting for artwork')}
      </div>
      {!artwork.length && !cutShapes.length && !drawTool && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-5">
          <div className="pointer-events-auto rounded-2xl border border-ink-700 bg-white/95 p-4 text-center shadow-sm">
            <p className="workshop-heading text-3xl">Drop images here</p>
            <div className="mt-3 flex justify-center gap-2">
              <button
                type="button"
                onClick={onBrowse}
                className="min-h-10 rounded-lg bg-pastel-lilac px-3 text-xs font-semibold text-laser-600"
              >
                Browse images
              </button>
              <button
                type="button"
                onClick={onAddText}
                className="min-h-10 rounded-lg bg-pastel-mint px-3 text-xs font-semibold text-vector-500"
              >
                Add text
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
