import type {
  BedSettings,
  Bounds,
  Overflow,
  Placement,
  PlacementRect,
  RasterSettings,
} from './types'

export interface ImageSize {
  width: number
  height: number
}

/** Clockwise degrees, normalized to the range [0, 360). */
export function normalizeRotation(degrees: number): number {
  const angle = Number.isFinite(degrees) ? degrees % 360 : 0
  return angle < 0 ? angle + 360 : angle || 0
}

export function artworkGeometry(placement: Placement, image: ImageSize) {
  const angle = normalizeRotation(placement.rotationDeg)
  const radians = (angle * Math.PI) / 180
  const cosine = angle % 90 === 0 ? [1, 0, -1, 0][angle / 90] : Math.cos(radians)
  const sine = angle % 90 === 0 ? [0, 1, 0, -1][angle / 90] : Math.sin(radians)
  const width = Math.max(1, placement.widthMm)
  const height = (width * image.height) / image.width
  return {
    radians,
    cosine,
    sine,
    width,
    height,
    boundsWidth: Math.abs(cosine) * width + Math.abs(sine) * height,
    boundsHeight: Math.abs(sine) * width + Math.abs(cosine) * height,
  }
}

export function rotatePlacement(
  placement: Placement,
  image: ImageSize | null,
  degrees: number,
): Placement {
  const next = { ...placement, rotationDeg: normalizeRotation(degrees) }
  if (!image || placement.anchor === 'center') return next
  const before = artworkGeometry(placement, image)
  const after = artworkGeometry(next, image)
  return {
    ...next,
    offsetXMm: next.offsetXMm + (before.boundsWidth - after.boundsWidth) / 2,
    offsetYMm: next.offsetYMm + (before.boundsHeight - after.boundsHeight) / 2,
  }
}

/** Corners of the artwork itself, in bed-space millimetres. */
export function artworkFrame(
  rect: PlacementRect,
  geometry: ReturnType<typeof artworkGeometry>,
): Float32Array {
  const { width, height, cosine, sine } = geometry
  const centerX = rect.x0 + rect.widthMm / 2
  const centerY = rect.y0 + rect.heightMm / 2
  const corners = [
    [-width / 2, -height / 2],
    [-width / 2, height / 2],
    [width / 2, height / 2],
    [width / 2, -height / 2],
  ]
  return Float32Array.from(
    corners.flatMap(([x, y]) => [centerX + x * cosine + y * sine, centerY - x * sine + y * cosine]),
  )
}

/**
 * Resolve an image placement into a bed-space rectangle (front-left origin, mm).
 * The rectangle encloses the rotated artwork.
 */
export function resolvePlacement(
  bed: BedSettings,
  placement: Placement,
  image: ImageSize | null,
): PlacementRect | null {
  if (!image || image.width <= 0 || image.height <= 0) return null

  const { boundsWidth: widthMm, boundsHeight: heightMm } = artworkGeometry(placement, image)

  const baseX = placement.anchor === 'center' ? (bed.widthMm - widthMm) / 2 : 0
  const baseY = placement.anchor === 'center' ? (bed.heightMm - heightMm) / 2 : 0

  return {
    x0: baseX + placement.offsetXMm,
    y0: baseY + placement.offsetYMm,
    widthMm,
    heightMm,
  }
}

export function placementOverflow(rect: PlacementRect | null, bed: BedSettings): Overflow | null {
  if (!rect) return null

  const left = Math.max(0, -rect.x0)
  const bottom = Math.max(0, -rect.y0)
  const right = Math.max(0, rect.x0 + rect.widthMm - bed.widthMm)
  const top = Math.max(0, rect.y0 + rect.heightMm - bed.heightMm)
  const total = left + right + bottom + top

  return total > 0 ? { left, right, bottom, top, total } : null
}

export interface GridSize {
  cols: number
  rows: number
  cells: number
  widthMm: number
  heightMm: number
}

export function computeGridSize(
  rect: PlacementRect | null,
  raster: Pick<RasterSettings, 'dotPitchMm' | 'lineSpacingMm'>,
): GridSize | null {
  if (!rect) return null

  const pitch = Math.max(0.01, raster.dotPitchMm)
  const spacing = Math.max(0.01, raster.lineSpacingMm)
  const cols = Math.max(1, Math.ceil(rect.widthMm / pitch))
  const rows = Math.max(1, Math.ceil(rect.heightMm / spacing))

  return {
    cols,
    rows,
    cells: cols * rows,
    widthMm: rect.widthMm,
    heightMm: rect.heightMm,
  }
}

/** Pick a starting width that leaves a comfortable margin on the bed. */
export function suggestWidthMm(bed: BedSettings, image: ImageSize): number {
  const aspect = image.width / Math.max(1, image.height)
  const byWidth = bed.widthMm * 0.7
  const byHeight = bed.heightMm * 0.7 * aspect
  return Math.round(Math.min(byWidth, byHeight) * 10) / 10
}

export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '—'
  const seconds = Math.round(totalSeconds)
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`
  return `${s}s`
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function rectFromBounds(bounds: Bounds | null): PlacementRect | null {
  if (!bounds) return null
  return {
    x0: bounds.minX,
    y0: bounds.minY,
    widthMm: bounds.maxX - bounds.minX,
    heightMm: bounds.maxY - bounds.minY,
  }
}
