import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { CUT_TOOLS, flattenCut, shapePoints, type DrawTool, type PointMm } from '@/lib/drawnCut'
import type { BedSettings } from '@/lib/types'
import { drawCutContours, type BedView } from './render'

interface Props {
  tool: DrawTool
  view: BedView
  bed: BedSettings
  onDraw: (tool: DrawTool, points: PointMm[]) => void
  onCancel: () => void
}

export function CutDrawing({ tool, view, bed, onDraw, onCancel }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const active = useRef<{ pointerId: number; start: PointMm; points: PointMm[] } | null>(null)
  const [preview, setPreview] = useState<PointMm[]>([])

  useLayoutEffect(() => {
    const surface = canvas.current
    if (!surface) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const width = surface.clientWidth
    const height = surface.clientHeight
    const pixelWidth = Math.round(width * ratio)
    const pixelHeight = Math.round(height * ratio)
    if (surface.width !== pixelWidth) surface.width = pixelWidth
    if (surface.height !== pixelHeight) surface.height = pixelHeight
    const ctx = surface.getContext('2d')
    if (!ctx) return
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, width, height)
    drawCutContours(ctx, view, bed.heightMm, [flattenCut(preview)], true)
  }, [view, bed.heightMm, preview])

  function mm(event: PointerEvent<HTMLCanvasElement>): PointMm {
    const bounds = event.currentTarget.getBoundingClientRect()
    return {
      x: (event.clientX - bounds.left - view.originX) / view.scale,
      y: bed.heightMm - (event.clientY - bounds.top - view.originY) / view.scale,
    }
  }

  function update(event: PointerEvent<HTMLCanvasElement>) {
    const stroke = active.current
    if (!stroke || stroke.pointerId !== event.pointerId) return []
    const raw = mm(event)
    const point = {
      x: Math.max(0, Math.min(bed.widthMm, raw.x)),
      y: Math.max(0, Math.min(bed.heightMm, raw.y)),
    }
    if (tool === 'freehand') {
      const last = stroke.points.at(-1) ?? stroke.start
      if (stroke.points.length < 4096 && Math.hypot(point.x - last.x, point.y - last.y) >= 0.2)
        stroke.points.push(point)
      return [...stroke.points]
    }
    return shapePoints(tool, stroke.start, point)
  }

  return (
    <canvas
      ref={canvas}
      tabIndex={0}
      aria-label={'Draw ' + CUT_TOOLS[tool].toLowerCase() + ' cut shape. Escape exits drawing.'}
      className="absolute inset-0 z-15 h-full w-full touch-none cursor-crosshair focus-visible:-outline-offset-2"
      onPointerDown={(event) => {
        if (event.button !== 0 || active.current) return
        const start = mm(event)
        if (start.x < 0 || start.x > bed.widthMm || start.y < 0 || start.y > bed.heightMm) return
        active.current = { pointerId: event.pointerId, start, points: [start] }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        if (active.current) setPreview(update(event))
      }}
      onPointerUp={(event) => {
        const points = update(event)
        active.current = null
        setPreview([])
        if (points.length >= 3) onDraw(tool, points)
      }}
      onPointerCancel={() => {
        active.current = null
        setPreview([])
      }}
      onLostPointerCapture={() => {
        active.current = null
        setPreview([])
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel()
      }}
    />
  )
}
