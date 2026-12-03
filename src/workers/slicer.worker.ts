import { tuneLuminance } from '@/lib/adjust'
import { measureCutPath } from '@/lib/cut'
import { MAX_GRID_CELLS } from '@/lib/defaults'
import { ditherLuminance } from '@/lib/dither'
import { estimateJobSeconds } from '@/lib/estimate'
import { buildGcode, gcodeByteLength, powerToS } from '@/lib/gcode'
import { computeGridSize, placementOverflow, resolvePlacement } from '@/lib/placement'
import { levelsToRgba, rgbaToLuminance } from '@/lib/preview'
import { buildRasterPath } from '@/lib/raster'
import { traceCutContours } from '@/lib/trace'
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
    cutLengthMm: 0,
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
  const { jobId, image, settings, sourceName } = request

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
    if (!settings.raster.enabled && !settings.cut.enabled) {
      warnings.push('Raster and cut are both off; the job would be empty.')
    }

    const stats = emptyStats(grid.cells)
    stats.warnings = warnings

    const { cols, rows } = grid
    let preview: ImageData | null = null
    let levels: Uint8Array | null = null
    let contours: Float32Array[] = []
    let toned: Float32Array | null = null

    if (settings.raster.enabled || settings.cut.enabled) {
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

      toned = tuneLuminance(luminance, {
        brightness: settings.raster.brightness,
        contrast: settings.raster.contrast,
        gamma: settings.raster.gamma,
      })

      if (settings.raster.enabled) {
        const dithered = ditherLuminance(toned, cols, rows, {
          mode: settings.raster.mode,
          serpentine: settings.raster.serpentine,
          levels: settings.raster.quantizeLevels,
          invert: settings.raster.invert,
        })
        levels = dithered.data

        preview = new ImageData(cols, rows)
        levelsToRgba(dithered.data, dithered.levels, preview.data)

        let burnCells = 0
        for (let i = 0; i < dithered.data.length; i++) {
          if (dithered.data[i] > 0) burnCells++
        }
        stats.burnCells = burnCells
      }
    }

    if (settings.cut.enabled && toned) {
      const traced = traceCutContours(toned, cols, rows, rect, {
        threshold: settings.cut.threshold,
        invert: settings.cut.invert,
        simplifyMm: settings.cut.simplifyMm,
      })
      contours = traced.contours
      stats.cutContours = contours.length
      stats.cutPoints = contours.reduce((sum, contour) => sum + contour.length / 2, 0)

      if (traced.truncated) {
        warnings.push(
          'Cut mask is very complex; contours were capped. Raise the threshold, simplify more, or shrink the image.',
        )
      }
      if (contours.length === 0) {
        warnings.push(
          `No cut contours at threshold ${settings.cut.threshold}. Lower the threshold or disable cutting.`,
        )
      }
      if (powerToS(settings.cut.powerPct, settings.machine) <= 0) {
        warnings.push('Cut power maps to S0; cut moves are skipped for safety.')
      }
      if (settings.cut.liftZMm > 0 && settings.machine.focusZMm <= 0) {
        warnings.push('Z hop is enabled but focus Z is 0; hops are skipped. Set a focus height first.')
      }
    }

    const path = levels
      ? buildRasterPath(levels, cols, rows, rect, {
          dotPitchMm: settings.raster.dotPitchMm,
          lineSpacingMm: settings.raster.lineSpacingMm,
          levels: settings.raster.mode === 'grayscale' ? settings.raster.quantizeLevels : 2,
          powerPct: settings.raster.powerPct,
          minPowerPct: settings.raster.minPowerPct,
          serpentine: settings.raster.serpentine,
          returnToOrigin: false,
        })
      : {
          segments: [],
          burnLengthMm: 0,
          travelLengthMm: 0,
          endX: 0,
          endY: 0,
        }

    const cutPasses = Math.max(1, Math.round(settings.cut.passes))
    const cutActive =
      settings.cut.enabled &&
      contours.length > 0 &&
      powerToS(settings.cut.powerPct, settings.machine) > 0

    const cutPath = cutActive
      ? measureCutPath(contours, cutPasses, path.endX, path.endY, false)
      : {
          burnLengthMm: 0,
          travelLengthMm: 0,
          toggles: 0,
          pointCount: 0,
          endX: path.endX,
          endY: path.endY,
        }

    const parkLengthMm = Math.hypot(cutPath.endX, cutPath.endY)
    const rasterFeed = Math.min(settings.raster.feedMmMin, settings.machine.maxFeedMmMin)
    const cutFeed = Math.min(settings.cut.feedMmMin, settings.machine.maxFeedMmMin)
    const travelFeed = Math.min(settings.machine.travelFeedMmMin, settings.machine.maxFeedMmMin)

    stats.rasterSegments = path.segments.length
    stats.burnLengthMm = path.burnLengthMm + cutPath.burnLengthMm
    stats.travelLengthMm = path.travelLengthMm + cutPath.travelLengthMm + parkLengthMm
    stats.cutLengthMm = cutActive ? cutPath.burnLengthMm : 0

    const phases: Array<{ burnLengthMm: number; travelLengthMm: number; burnFeedMmMin: number }> =
      []
    if (path.segments.length > 0) {
      phases.push({
        burnLengthMm: path.burnLengthMm,
        travelLengthMm: path.travelLengthMm,
        burnFeedMmMin: rasterFeed,
      })
    }
    if (cutActive) {
      phases.push({
        burnLengthMm: cutPath.burnLengthMm,
        travelLengthMm: cutPath.travelLengthMm + parkLengthMm,
        burnFeedMmMin: cutFeed,
      })
    } else if (phases.length > 0) {
      const last = phases[phases.length - 1]
      last.travelLengthMm += parkLengthMm
    }

    stats.estimatedSeconds = estimateJobSeconds({
      phases,
      travelFeedMmMin: travelFeed,
      laserToggles: path.segments.length * 2 + cutPath.toggles,
    })

    if (jobId !== activeJob) return

    // Paint the preview before serializing; a large file can take a moment and
    // the operator should see the burn pattern immediately.
    const previewContours = contours.map((contour) => contour.slice())
    const transfer: Transferable[] = previewContours.map(
      (contour) => contour.buffer as ArrayBuffer,
    )
    if (preview) transfer.push(preview.data.buffer as ArrayBuffer)

    scope.postMessage(
      {
        type: 'preview',
        jobId,
        raster: preview,
        contours: previewContours,
        bounds: boundsOf(rect),
        stats,
      },
      transfer,
    )

    const gcode = buildGcode({
      settings,
      source: { name: sourceName, width: image.width, height: image.height },
      segments: path.segments,
      contours,
      stats,
    })
    stats.gcodeBytes = gcodeByteLength(gcode)
    if (stats.gcodeBytes > 32 * 1024 * 1024) {
      stats.warnings.push(
        'G-code is over 32 MB; some 8-bit boards may stutter reading the file from SD.',
      )
    }

    scope.postMessage({ type: 'gcode', jobId, gcode, stats })
  } catch (error) {
    if (jobId === activeJob) {
      scope.postMessage({
        type: 'error',
        jobId,
        message: error instanceof Error ? error.message : 'Slicing failed.',
      })
    }
  } finally {
    image.close()
  }
}
