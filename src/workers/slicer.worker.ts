import { tuneLuminance } from '@/lib/adjust'
import { MAX_GRID_CELLS } from '@/lib/defaults'
import { ditherLuminance } from '@/lib/dither'
import { computeGridSize, placementOverflow, resolvePlacement } from '@/lib/placement'
import { levelsToRgba, rgbaToLuminance } from '@/lib/preview'
import type { PlacementRect, SliceSettings, SliceStats } from '@/lib/types'
import type { SliceRequest, WorkerRequest, WorkerResponse } from './protocol'

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
  postMessage: (message: WorkerResponse, transfer?: Transferable[]) => void
}

const scope = self as unknown as WorkerScope

/** The most recent job id. Results from superseded jobs are discarded. */
let activeJob = 0

scope.onmessage = (event) => {
  const message = event.data
  if (message.type === 'cancel') {
    if (message.jobId === activeJob) activeJob = -1
    return
  }

  activeJob = message.jobId
  void handleSlice(message)
}

function boundsOf(rect: PlacementRect) {
  return {
    minX: rect.x0,
    minY: rect.y0,
    maxX: rect.x0 + rect.widthMm,
    maxY: rect.y0 + rect.heightMm,
  }
}

function emptyStats(cells: number): SliceStats {
  return {
    rasterCells: cells,
    burnCells: 0,
    rasterSegments: 0,
    cutContours: 0,
    cutPoints: 0,
    burnLengthMm: 0,
    travelLengthMm: 0,
    estimatedSeconds: 0,
    gcodeBytes: 0,
    warnings: [],
  }
}

function drawRotated(
  ctx: OffscreenCanvasRenderingContext2D,
  image: ImageBitmap,
  cols: number,
  rows: number,
  rotationDeg: SliceSettings['placement']['rotationDeg'],
): void {
  ctx.save()
  switch (rotationDeg) {
    case 90:
      ctx.translate(cols, 0)
      ctx.rotate(Math.PI / 2)
      ctx.drawImage(image, 0, 0, rows, cols)
      break
    case 180:
      ctx.translate(cols, rows)
      ctx.rotate(Math.PI)
      ctx.drawImage(image, 0, 0, cols, rows)
      break
    case 270:
      ctx.translate(0, rows)
      ctx.rotate(-Math.PI / 2)
      ctx.drawImage(image, 0, 0, rows, cols)
      break
    default:
      ctx.drawImage(image, 0, 0, cols, rows)
      break
  }
  ctx.restore()
}

async function handleSlice(request: SliceRequest): Promise<void> {
  const { jobId, image, settings } = request
  let transferred = false

  try {
    const rect = resolvePlacement(settings.bed, settings.placement, {
      width: image.width,
      height: image.height,
    })
    if (!rect) throw new Error('The image has no usable dimensions.')

    const grid = computeGridSize(rect, settings.raster)
    if (!grid) throw new Error('Could not compute a raster grid.')

    if (grid.cells > MAX_GRID_CELLS) {
      throw new Error(
        `Grid is ${grid.cells.toLocaleString()} cells, above the 16 M guard. Raise the pitch or shrink the image.`,
      )
    }

    const overflow = placementOverflow(rect, settings.bed)
    const warnings: string[] = []
    if (overflow) {
      warnings.push(`Placement is ${overflow.total.toFixed(1)} mm outside the bed.`)
    }
    if (grid.cells > 4_000_000) {
      warnings.push('Very large grid — slicing and preview may feel slow.')
    }

    const stats = emptyStats(grid.cells)
    stats.warnings = warnings

    if (!settings.raster.enabled) {
      warnings.push('Raster engraving is off.')
      scope.postMessage({
        type: 'preview',
        jobId,
        raster: null,
        contours: [],
        bounds: boundsOf(rect),
        stats,
      })
      return
    }

    const { cols, rows } = grid
    const canvas = new OffscreenCanvas(cols, rows)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.')

    // Paper is white; transparent source pixels read as unburned.
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, cols, rows)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    drawRotated(ctx, image, cols, rows, settings.placement.rotationDeg)

    const pixels = ctx.getImageData(0, 0, cols, rows)
    const luminance = new Float32Array(cols * rows)
    rgbaToLuminance(pixels.data, luminance)

    const toned = tuneLuminance(luminance, {
      brightness: settings.raster.brightness,
      contrast: settings.raster.contrast,
      gamma: settings.raster.gamma,
    })

    const dithered = ditherLuminance(toned, cols, rows, {
      mode: settings.raster.mode,
      serpentine: settings.raster.serpentine,
      levels: settings.raster.quantizeLevels,
      invert: settings.raster.invert,
    })

    const preview = new ImageData(cols, rows)
    levelsToRgba(dithered.data, dithered.levels, preview.data)

    let burnCells = 0
    for (let i = 0; i < dithered.data.length; i++) {
      if (dithered.data[i] > 0) burnCells++
    }
    stats.burnCells = burnCells

    if (jobId !== activeJob) {
      image.close()
      return
    }

    scope.postMessage(
      {
        type: 'preview',
        jobId,
        raster: preview,
        contours: [],
        bounds: boundsOf(rect),
        stats,
      },
      [preview.data.buffer as ArrayBuffer],
    )
    transferred = true
  } catch (error) {
    if (jobId === activeJob) {
      scope.postMessage({
        type: 'error',
        jobId,
        message: error instanceof Error ? error.message : 'Slicing failed.',
      })
    }
  } finally {
    if (!transferred) image.close()
  }
}
