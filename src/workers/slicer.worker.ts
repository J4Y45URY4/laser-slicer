import { flattenCut } from '@/lib/drawnCut'
import { stickerGrid, stickerMask } from '@/lib/sticker'
import { TOGGLE_SECONDS } from '@/lib/estimate'
import { tuneLuminance } from '@/lib/adjust'
import { measureCutPath, optimizeCutEntries } from '@/lib/cut'
import { FLAVOR_INFO, MAX_GRID_CELLS } from '@/lib/defaults'
import { ditherLuminance } from '@/lib/dither'
import { buildSimulatedGcode, gcodeByteLength, powerToS, Z_FEED_MM_MIN } from '@/lib/gcode'
import {
  artworkFrame,
  artworkGeometry,
  computeGridSize,
  placementOverflow,
  resolvePlacement,
} from '@/lib/placement'
import { levelsToRgba, rgbaToLuminance } from '@/lib/preview'
import {
  buildRasterPath,
  optimizeRasterPath,
  type RasterPathOptions,
  type RasterSegment,
} from '@/lib/raster'
import { buildCutMask, traceBinaryCutMask, traceCutContours } from '@/lib/trace'
import type { PlacementRect, SliceStats } from '@/lib/types'
import type { ArtworkPreview, SliceRequest, WorkerRequest, WorkerResponse } from './protocol'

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
  geometry: ReturnType<typeof artworkGeometry>,
): void {
  ctx.save()
  ctx.translate(cols / 2, rows / 2)
  ctx.scale(cols / geometry.boundsWidth, rows / geometry.boundsHeight)
  ctx.rotate(geometry.radians)
  ctx.drawImage(image, -geometry.width / 2, -geometry.height / 2, geometry.width, geometry.height)
  ctx.restore()
}

/** Clip the empty corners of a rotated raster, including when inversion is enabled. */
function rotationCoverage(
  cols: number,
  rows: number,
  geometry: ReturnType<typeof artworkGeometry>,
) {
  const { cosine, sine, width, height, boundsWidth, boundsHeight } = geometry
  if (cosine === 0 || sine === 0) return undefined
  const coverage = new Uint8Array(cols * rows)
  const stepX = boundsWidth / cols
  const stepY = boundsHeight / rows
  for (let row = 0; row < rows; row++) {
    const y = (row + 0.5) * stepY - boundsHeight / 2
    for (let col = 0; col < cols; col++) {
      const x = (col + 0.5) * stepX - boundsWidth / 2
      if (
        Math.abs(x * cosine + y * sine) <= width / 2 &&
        Math.abs(y * cosine - x * sine) <= height / 2
      ) {
        coverage[row * cols + col] = 1
      }
    }
  }
  return coverage
}

async function handleSlice(request: SliceRequest): Promise<void> {
  const { jobId, objects, cutShapes, settings, sourceName } = request

  try {
    const stats = emptyStats(0)
    const warnings = stats.warnings
    const layers: ArtworkPreview[] = []
    const segments: RasterSegment[] = []
    const contours: Float32Array[] = []
    const activeSurfaces = new Map<
      string,
      NonNullable<SliceRequest['objects'][number]['surface']>
    >()
    let rasterBurn = 0
    let rasterTravel = 0
    let rasterEndX = 0
    let rasterEndY = 0
    let bounds: ReturnType<typeof boundsOf> | null = null

    function addBounds(next: ReturnType<typeof boundsOf>) {
      bounds = bounds
        ? {
            minX: Math.min(bounds.minX, next.minX),
            minY: Math.min(bounds.minY, next.minY),
            maxX: Math.max(bounds.maxX, next.maxX),
            maxY: Math.max(bounds.maxY, next.maxY),
          }
        : next
    }

    for (const shape of cutShapes) {
      for (const { x, y } of shape.points) {
        addBounds({ minX: x, minY: y, maxX: x, maxY: y })
      }
      if (!settings.cut.enabled) continue
      const path = flattenCut(shape.points)
      contours.push(path)
      stats.cutContours++
      stats.cutPoints += shape.points.length
    }

    for (const object of objects) {
      const { image, placement } = object
      const size = { width: image.width, height: image.height }
      const rect = resolvePlacement(settings.bed, placement, size)
      if (!rect) throw new Error('An artwork item has no usable dimensions.')
      const geometry = artworkGeometry(placement, size)
      addBounds(boundsOf(rect))

      const overflow = placementOverflow(rect, settings.bed)
      if (overflow)
        warnings.push(`Artwork extends ${overflow.total.toFixed(1)} mm outside the bed.`)
      const surface = object.surface
      const raster = surface
        ? {
            ...settings.raster,
            powerPct: surface.powerPct,
            feedMmMin: surface.feedMmMin,
            mode: surface.mode,
          }
        : settings.raster
      const engrave = raster.enabled && object.engrave && surface?.enabled !== false
      if (engrave && surface && surface.feedMmMin > settings.machine.maxFeedMmMin) {
        warnings.push(
          'Surface "' +
            (surface.name.trim() || 'Unnamed surface') +
            '" speed was limited by the machine maximum.',
        )
      }
      const cut = settings.cut.enabled ? object.cut : 'none'
      const grid =
        engrave || cut === 'outline' || cut === 'sticker'
          ? computeGridSize(rect, settings.raster)
          : null
      if (grid && stats.rasterCells + grid.cells > MAX_GRID_CELLS) {
        throw new Error(
          'The job exceeds 16 million grid cells. Increase dot pitch or reduce artwork size.',
        )
      }
      if (grid) stats.rasterCells += grid.cells
      const { cols, rows } = grid ?? { cols: 0, rows: 0 }
      const coverage = grid ? rotationCoverage(cols, rows, geometry) : undefined
      let preview: ImageData | null = null
      let levels: Uint8Array | null = null
      let toned: Float32Array | null = null
      let itemContours: Float32Array[] = []
      if (grid) {
        const canvas = new OffscreenCanvas(cols, rows)
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.')

        // Paper is white; transparent source pixels read as unburned.
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, cols, rows)
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        drawRotated(ctx, image, cols, rows, geometry)

        const pixels = ctx.getImageData(0, 0, cols, rows)
        const luminance = new Float32Array(cols * rows)
        rgbaToLuminance(pixels.data, luminance)

        toned = tuneLuminance(luminance, {
          brightness: settings.raster.brightness,
          contrast: settings.raster.contrast,
          gamma: settings.raster.gamma,
        })

        if (engrave) {
          const dithered = ditherLuminance(toned, cols, rows, {
            mode: raster.mode,
            serpentine: settings.raster.serpentine,
            levels: raster.quantizeLevels,
            invert: settings.raster.invert,
          })
          levels = dithered.data
          if (coverage) {
            for (let i = 0; i < coverage.length; i++) {
              if (!coverage[i]) levels[i] = 0
            }
          }

          preview = new ImageData(cols, rows)
          levelsToRgba(dithered.data, dithered.levels, preview.data)

          let burnCells = 0
          for (let i = 0; i < dithered.data.length; i++) {
            if (dithered.data[i] > 0) burnCells++
          }
          stats.burnCells += burnCells
        }
      }

      if (cut === 'outline' && toned) {
        const traced = traceCutContours(toned, cols, rows, rect, {
          threshold: settings.cut.threshold,
          invert: settings.cut.invert,
          simplifyMm: settings.cut.simplifyMm,
          coverage,
        })
        itemContours = traced.contours
        if (traced.truncated) warnings.push('An outline was truncated at the contour limit.')
        if (!itemContours.length)
          warnings.push('An artwork outline is empty. Adjust the cut threshold.')
      } else if (cut === 'sticker' && toned) {
        const margin = Math.max(0, Math.min(10, settings.cut.stickerMarginMm ?? 1))
        const expanded = stickerGrid(rect, cols, rows, margin)
        if (expanded.cols * expanded.rows > MAX_GRID_CELLS) {
          throw new Error(
            'Sticker outline is too large at this detail. Increase dot pitch or reduce size or margin.',
          )
        }
        const mask = buildCutMask(toned, settings.cut.threshold, settings.cut.invert, coverage)
        const traced = traceBinaryCutMask(
          stickerMask(mask, cols, rows, expanded, margin),
          expanded.cols,
          expanded.rows,
          expanded.rect,
          settings.cut,
        )
        itemContours = traced.contours
        if (traced.truncated) warnings.push('A sticker outline was truncated at the contour limit.')
        if (!itemContours.length)
          warnings.push('No sticker outline was found. Adjust the cut threshold.')
      } else if (cut === 'frame') {
        itemContours = [artworkFrame(rect, geometry)]
      }

      if (cut === 'sticker') {
        let outside = false
        for (const contour of itemContours) {
          for (let i = 0; i < contour.length; i += 2) {
            const x = contour[i]
            const y = contour[i + 1]
            addBounds({ minX: x, minY: y, maxX: x, maxY: y })
            outside ||= x < 0 || x > settings.bed.widthMm || y < 0 || y > settings.bed.heightMm
          }
        }
        if (outside)
          warnings.push(
            'A sticker outline extends outside the bed. Move or resize the artwork or reduce its margin.',
          )
      }
      stats.cutContours += itemContours.length
      stats.cutPoints += itemContours.reduce((sum, contour) => sum + contour.length / 2, 0)
      if (stats.cutContours > 20_000 || stats.cutPoints > 250_000) {
        throw new Error(
          'This job contains too many cut points. Increase outline simplification or use fewer outlines.',
        )
      }
      for (const contour of itemContours) contours.push(contour)
      layers.push({ id: object.id, rect, placement, size, raster: preview, contours: itemContours })

      if (levels) {
        const machine = settings.machine
        const effectiveScale = machine.sMax * machine.powerScale
        const axis = raster.scanAxis ?? 'auto'
        // Swapping unequal pitches changes the track spacing and distance per cell.
        const compareAxes =
          axis === 'auto' && Math.abs(raster.dotPitchMm - raster.lineSpacingMm) < 1e-9
        const firstCut =
          settings.cut.enabled && powerToS(settings.cut.powerPct, machine) > 0
            ? contours[0]
            : undefined
        const options: RasterPathOptions = {
          dotPitchMm: raster.dotPitchMm,
          lineSpacingMm: raster.lineSpacingMm,
          levels: raster.mode === 'grayscale' ? raster.quantizeLevels : 2,
          powerPct: raster.powerPct,
          minPowerPct: raster.minPowerPct,
          serpentine: raster.serpentine,
          start: { x: rasterEndX, y: rasterEndY },
          finish:
            object === objects.at(-1)
              ? { x: firstCut?.[0] ?? 0, y: firstCut?.[1] ?? 0 }
              : undefined,
          minimumCommandPower: effectiveScale > 0 ? 5000 / effectiveScale : Infinity,
          returnToOrigin: false,
          axis: compareAxes && raster.serpentine ? undefined : axis === 'y' ? 'y' : 'x',
        }
        const path = raster.serpentine
          ? optimizeRasterPath(levels, cols, rows, rect, options, {
              burnFeed: Math.max(1, Math.round(Math.min(raster.feedMmMin, machine.maxFeedMmMin))),
              travelFeed: Math.max(
                1,
                Math.round(Math.min(machine.travelFeedMmMin, machine.maxFeedMmMin)),
              ),
              switchSeconds: machine.toggleDelaySeconds ?? TOGGLE_SECONDS,
            })
          : buildRasterPath(levels, cols, rows, rect, options)
        for (const segment of path.segments) {
          if (surface) segment.feedMmMin = surface.feedMmMin
          segments.push(segment)
        }
        rasterBurn += path.burnLengthMm
        rasterTravel += path.travelLengthMm
        rasterEndX = path.endX
        rasterEndY = path.endY
        if (path.burnLengthMm > 0) {
          if (surface) activeSurfaces.set(surface.id, surface)
        }
      }
      image.close()
    }

    if (stats.rasterCells > 4_000_000)
      warnings.push('Large job. The preview may take longer to update.')
    const { machine, raster, cut } = settings
    const cutPasses = Math.max(1, Math.round(cut.passes))
    const cutActive = cut.enabled && contours.length > 0 && powerToS(cut.powerPct, machine) > 0
    if (!segments.length && !cutActive) warnings.push('This job has no engraving or cutting moves.')
    else if (!segments.length) warnings.push('This is a cut-only job. No artwork will be engraved.')
    if (contours.length && !cutActive) warnings.push('Cut power maps to S0; cut moves are skipped.')
    if (cutActive && cut.liftZMm > 0 && machine.focusZMm <= 0) {
      warnings.push('Z hop needs a focus height above 0; hops are skipped.')
    }
    if (!machine.homeXY)
      warnings.push('XY homing is off. Confirm the machine origin before running.')
    if (machine.sMax !== FLAVOR_INFO[machine.flavor].sMax) {
      warnings.push(
        'S-max differs from the output mode default. Confirm the range used by your controller.',
      )
    }
    if (
      machine.travelFeedMmMin > machine.maxFeedMmMin ||
      (segments.some((segment) => segment.feedMmMin === undefined) &&
        raster.feedMmMin > machine.maxFeedMmMin) ||
      (cutActive && cut.feedMmMin > machine.maxFeedMmMin)
    ) {
      warnings.push('One or more speeds exceed the machine maximum and will be limited.')
    }

    const travelFeed = Math.max(
      1,
      Math.round(Math.min(machine.travelFeedMmMin, machine.maxFeedMmMin)),
    )
    const hop = machine.focusZMm > 0 ? Math.min(10, cut.liftZMm) : 0
    const routedContours = cutActive
      ? optimizeCutEntries(contours, {
          passes: cutPasses,
          startX: rasterEndX,
          startY: rasterEndY,
          hopDistance: (2 * hop * travelFeed) / Z_FEED_MM_MIN,
        })
      : contours
    const cutPath = cutActive
      ? measureCutPath(routedContours, cutPasses, rasterEndX, rasterEndY, false)
      : {
          burnLengthMm: 0,
          travelLengthMm: 0,
          toggles: 0,
          pointCount: 0,
          endX: rasterEndX,
          endY: rasterEndY,
        }

    const parkLengthMm = Math.hypot(cutPath.endX, cutPath.endY)

    stats.rasterSegments = segments.length
    stats.burnLengthMm = rasterBurn + cutPath.burnLengthMm
    stats.travelLengthMm = rasterTravel + cutPath.travelLengthMm + parkLengthMm
    stats.cutLengthMm = cutActive ? cutPath.burnLengthMm : 0

    if (jobId !== activeJob) return

    const previewLayers = layers.map((layer) => ({
      ...layer,
      contours: layer.contours.map((contour) => contour.slice()),
    }))
    const transfer: Transferable[] = []
    for (const layer of previewLayers) {
      if (layer.raster) transfer.push(layer.raster.data.buffer as ArrayBuffer)
      for (const contour of layer.contours) transfer.push(contour.buffer as ArrayBuffer)
    }
    scope.postMessage({ type: 'preview', jobId, layers: previewLayers, bounds, stats }, transfer)

    const { gcode, timeline, seconds, truncated } = buildSimulatedGcode({
      settings,
      source: {
        name: sourceName,
        width: layers[0]?.size.width ?? 0,
        height: layers[0]?.size.height ?? 0,
      },
      segments,
      surfaces: [...activeSurfaces.values()],
      contours: routedContours,
      stats,
    })
    stats.estimatedSeconds = seconds
    if (truncated)
      warnings.push(
        'This job has too many moves for playback. The time estimate and export are still available.',
      )
    stats.gcodeBytes = gcodeByteLength(gcode)
    if (stats.gcodeBytes > 32 * 1024 * 1024) {
      stats.warnings.push(
        'G-code is over 32 MB; some 8-bit boards may stutter reading the file from SD.',
      )
    }

    scope.postMessage(
      { type: 'gcode', jobId, gcode, stats, timeline },
      timeline ? [timeline.data.buffer as ArrayBuffer] : [],
    )
  } catch (error) {
    if (jobId === activeJob) {
      scope.postMessage({
        type: 'error',
        jobId,
        message: error instanceof Error ? error.message : 'Slicing failed.',
      })
    }
  } finally {
    for (const { image } of objects) image.close()
  }
}
