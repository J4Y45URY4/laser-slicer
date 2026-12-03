import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { placementOverflow, resolvePlacement } from '@/lib/placement'
import { useSlicerStore } from '@/store/useSlicerStore'
import { useSliceRuntimeStore } from '@/store/useSliceRuntimeStore'
import { drawBedScene } from './render'

function layerChipClass(active: boolean): string {
  return `flex items-center gap-1.5 rounded-full border px-2 py-1 font-mono text-[10px] uppercase tracking-wide transition ${
    active
      ? 'border-white/10 bg-ink-850/90 text-ink-200'
      : 'border-white/5 bg-ink-850/50 text-ink-500 hover:text-ink-300'
  }`
}

function statusStyle(status: string): { dot: string; text: string } {
  switch (status) {
    case 'slicing':
      return { dot: 'bg-laser-500 animate-pulse', text: 'slicing' }
    case 'ready':
      return { dot: 'bg-vector-500', text: 'live' }
    case 'error':
      return { dot: 'bg-danger-500', text: 'error' }
    default:
      return { dot: 'bg-ink-500', text: 'idle' }
  }
}

export function PreviewStage() {
  const settings = useSlicerStore((state) => state.settings)
  const image = useSlicerStore((state) => state.image)
  const setRaster = useSlicerStore((state) => state.setRaster)
  const setCut = useSlicerStore((state) => state.setCut)
  const rasterImage = useSliceRuntimeStore((state) => state.raster)
  const contours = useSliceRuntimeStore((state) => state.contours)
  const status = useSliceRuntimeStore((state) => state.status)

  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  const rect = resolvePlacement(settings.bed, settings.placement, image)
  const overflow = placementOverflow(rect, settings.bed)
  const badge = statusStyle(status)

  useLayoutEffect(() => {
    const element = wrapRef.current
    if (!element) return

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const { width, height } = entry.contentRect
      setSize({ width: Math.round(width), height: Math.round(height) })
    })

    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || size.width < 4 || size.height < 4) return

    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(size.width * dpr)
    canvas.height = Math.round(size.height * dpr)

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rasterSource: HTMLCanvasElement | null = null
    if (rasterImage && rasterImage.width > 0 && rasterImage.height > 0) {
      const offscreen = document.createElement('canvas')
      offscreen.width = rasterImage.width
      offscreen.height = rasterImage.height
      const offscreenCtx = offscreen.getContext('2d')
      if (offscreenCtx) {
        offscreenCtx.putImageData(rasterImage, 0, 0)
        rasterSource = offscreen
      }
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawBedScene(ctx, size.width, size.height, {
      bedWidthMm: settings.bed.widthMm,
      bedHeightMm: settings.bed.heightMm,
      rect,
      overflow: overflow !== null,
      raster: rasterSource,
      contours,
    })
  }, [size, settings.bed, rect, overflow, rasterImage, contours])

  return (
    <div
      ref={wrapRef}
      className="relative h-full w-full overflow-hidden rounded-xl bg-ink-950 ring-1 ring-white/5"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />

      <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1">
        <span className="w-fit rounded-full bg-ink-850/90 px-2 py-1 font-mono text-[10px] text-ink-200 ring-1 ring-white/10">
          BED {settings.bed.widthMm} × {settings.bed.heightMm} mm
        </span>
        <span className="w-fit rounded-full bg-ink-850/70 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wide text-ink-500 ring-1 ring-white/5">
          origin front-left
        </span>
      </div>

      <div className="pointer-events-none absolute right-3 top-3 flex items-center gap-2">
        <span className="flex items-center gap-1.5 rounded-full bg-ink-850/90 px-2 py-1 ring-1 ring-white/10">
          <span className={`size-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />
          <span className="font-mono text-[10px] uppercase tracking-wide text-ink-300">
            {badge.text}
          </span>
        </span>
        <span className="rounded-full bg-ink-850/90 px-2 py-1 font-mono text-[10px] text-ink-300 ring-1 ring-white/10">
          {image ? `${image.width} × ${image.height} px` : 'no image'}
        </span>
      </div>

      <div className="absolute bottom-3 left-3 flex gap-2">
        <button
          type="button"
          onClick={() => setRaster({ enabled: !settings.raster.enabled })}
          className={layerChipClass(settings.raster.enabled)}
          title="Toggle raster engraving"
        >
          <span className="size-1.5 rounded-full bg-laser-500" aria-hidden="true" />
          Engrave
        </button>
        <button
          type="button"
          onClick={() => setCut({ enabled: !settings.cut.enabled })}
          className={layerChipClass(settings.cut.enabled)}
          title="Toggle cut paths"
        >
          <span className="size-1.5 rounded-full bg-vector-500" aria-hidden="true" />
          Cut
        </button>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {status === 'slicing'
          ? 'Generating preview'
          : status === 'ready'
            ? 'Preview ready'
            : status === 'error'
              ? 'Preview failed'
              : 'No preview'}
      </span>

      {!image && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
          <div className="flex max-w-[260px] flex-col items-center gap-2 rounded-xl bg-ink-950/70 px-6 py-5 text-center ring-1 ring-white/5 backdrop-blur-sm">
            <svg
              viewBox="0 0 24 24"
              className="size-7 text-laser-500/70"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="18" height="16" rx="2.5" />
              <circle cx="8.5" cy="9.5" r="1.6" />
              <path d="M4 17l4.5-4.5 3.5 3 3-2.5L20 17" strokeLinejoin="round" />
            </svg>
            <p className="text-[12px] font-medium text-ink-200">Drop an image to start</p>
            <p className="text-[10px] leading-relaxed text-ink-500">
              It will appear here at bed scale, ready to engrave or cut.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
