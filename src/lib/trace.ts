import type { PlacementRect } from './types'

export interface TraceOptions {
  /** Luminance cutoff, 0-255. Pixels below it are "cut here". */
  threshold: number
  /** Flip the mask so bright pixels are cut instead of dark ones. */
  invert: boolean
  /** Ramer-Douglas-Peucker tolerance, in millimetres. */
  simplifyMm: number
  /** Cells outside the artwork footprint are always excluded. */
  coverage?: Uint8Array
  /** Contours shorter than this are noise and get dropped. Default 0.5 mm. */
  minLengthMm?: number
  /** Hard cap so a noisy mask cannot exhaust memory. Default 20,000. */
  maxContours?: number
  /** Hard cap on simplified points across all contours. Default 250,000. */
  maxPoints?: number
}

export interface TraceResult {
  /** Closed contours in bed-space millimetres, flat [x0, y0, x1, y1, ...]. */
  contours: Float32Array[]
  /** Number of mask cells that belong to the cut region. */
  insideCells: number
  /** True when a cap stopped tracing before the whole mask was processed. */
  truncated: boolean
}

const DEFAULT_MIN_LENGTH_MM = 0.5
const DEFAULT_MAX_CONTOURS = 20_000
const DEFAULT_MAX_POINTS = 250_000
/** Guard against pathological masks; each segment costs two adjacency slots. */
const MAX_SEGMENTS = 1_000_000

/** Threshold a 0..1 luminance buffer into a binary cut mask. */
export function buildCutMask(
  luminance: Float32Array,
  threshold: number,
  invert: boolean,
  coverage?: Uint8Array,
): Uint8Array {
  const mask = new Uint8Array(luminance.length)
  const cutoff = Math.max(0, Math.min(255, threshold)) / 255
  for (let i = 0; i < luminance.length; i++) {
    if (coverage && !coverage[i]) continue
    const dark = luminance[i] < cutoff
    mask[i] = (invert ? !dark : dark) ? 1 : 0
  }
  return mask
}

/**
 * Trace a binary mask into closed contours with marching squares.
 *
 * The mask is padded with one ring of "outside" samples so every contour closes
 * inside the sampled lattice. Sample `(i, j)` of the padded field maps to the
 * centre of pixel `(i - 1, j - 1)`; edge midpoints therefore land exactly on
 * pixel boundaries in bed space.
 */
export function traceCutContours(
  luminance: Float32Array,
  cols: number,
  rows: number,
  rect: PlacementRect,
  options: TraceOptions,
): TraceResult {
  if (cols <= 0 || rows <= 0 || luminance.length < cols * rows) {
    return { contours: [], insideCells: 0, truncated: false }
  }

  return traceBinaryCutMask(
    buildCutMask(luminance, options.threshold, options.invert, options.coverage),
    cols,
    rows,
    rect,
    options,
  )
}

export function traceBinaryCutMask(
  mask: Uint8Array,
  cols: number,
  rows: number,
  rect: PlacementRect,
  options: Pick<TraceOptions, 'simplifyMm' | 'minLengthMm' | 'maxContours' | 'maxPoints'>,
): TraceResult {
  let insideCells = 0
  for (let i = 0; i < mask.length; i++) insideCells += mask[i]

  const minLength = Math.max(0, options.minLengthMm ?? DEFAULT_MIN_LENGTH_MM)
  const maxContours = Math.max(1, options.maxContours ?? DEFAULT_MAX_CONTOURS)
  const maxPoints = Math.max(1, options.maxPoints ?? DEFAULT_MAX_POINTS)
  const tolerance = Math.max(0, options.simplifyMm)

  const { adjacency, truncated: segmentTruncated } = buildAdjacency(mask, cols, rows)

  const pitchX = rect.widthMm / cols
  const pitchY = rect.heightMm / rows
  const keyWidth = 2 * cols + 3
  const left = rect.x0
  const top = rect.y0 + rect.heightMm

  const contours: Float32Array[] = []
  const visited = new Set<number>()
  let totalPoints = 0
  let truncated = segmentTruncated

  for (const start of adjacency.keys()) {
    if (visited.has(start)) continue
    const loop = walkLoop(adjacency, start, visited)
    if (loop.length < 4) continue

    const contour = simplifyLoop(loop, keyWidth, left, top, pitchX, pitchY, tolerance)
    if (!contour) continue

    const points = contour.length / 2
    const perimeter = contourPerimeter(contour)
    if (perimeter < minLength) continue

    if (contours.length >= maxContours || totalPoints + points > maxPoints) {
      truncated = true
      break
    }

    contours.push(contour)
    totalPoints += points
  }

  return { contours, insideCells, truncated }
}

interface AdjacencyResult {
  adjacency: Map<number, number[]>
  truncated: boolean
}

function buildAdjacency(mask: Uint8Array, cols: number, rows: number): AdjacencyResult {
  const stride = cols + 1
  const field = new Uint8Array(stride * (rows + 1))
  for (let y = 0; y < rows; y++) {
    field.set(mask.subarray(y * cols, (y + 1) * cols), (y + 1) * stride + 1)
  }

  const keyWidth = 2 * cols + 3
  const adjacency = new Map<number, number[]>()
  let segments = 0
  let truncated = false

  const link = (ax: number, ay: number, bx: number, by: number): void => {
    const a = ay * keyWidth + ax
    const b = by * keyWidth + bx
    let listA = adjacency.get(a)
    if (!listA) {
      listA = []
      adjacency.set(a, listA)
    }
    listA.push(b)
    let listB = adjacency.get(b)
    if (!listB) {
      listB = []
      adjacency.set(b, listB)
    }
    listB.push(a)
    segments++
  }

  const T = (i: number, j: number): [number, number] => [2 * i + 1, 2 * j]
  const R = (i: number, j: number): [number, number] => [2 * i + 2, 2 * j + 1]
  const B = (i: number, j: number): [number, number] => [2 * i + 1, 2 * j + 2]
  const L = (i: number, j: number): [number, number] => [2 * i, 2 * j + 1]

  outer: for (let j = 0; j < rows; j++) {
    const row = j * stride
    for (let i = 0; i < cols; i++) {
      const a = field[row + i]
      const b = field[row + i + 1]
      const c = field[row + stride + i + 1]
      const d = field[row + stride + i]
      const code = (a << 3) | (b << 2) | (c << 1) | d
      if (code === 0 || code === 15) continue

      switch (code) {
        case 1:
        case 14:
          link(...L(i, j), ...B(i, j))
          break
        case 3:
        case 12:
          link(...L(i, j), ...R(i, j))
          break
        case 2:
        case 13:
          link(...B(i, j), ...R(i, j))
          break
        case 4:
        case 11:
          link(...T(i, j), ...R(i, j))
          break
        case 6:
        case 9:
          link(...T(i, j), ...B(i, j))
          break
        case 7:
        case 8:
          link(...T(i, j), ...L(i, j))
          break
        case 5:
          // Saddle: join the two inside corners through the cell centre.
          link(...T(i, j), ...L(i, j))
          link(...B(i, j), ...R(i, j))
          break
        case 10:
          link(...T(i, j), ...R(i, j))
          link(...B(i, j), ...L(i, j))
          break
        default:
          break
      }

      if (segments > MAX_SEGMENTS) {
        truncated = true
        break outer
      }
    }
  }

  return { adjacency, truncated }
}

/** Follow degree-2 crossing points until the loop returns to its start. */
function walkLoop(adjacency: Map<number, number[]>, start: number, visited: Set<number>): number[] {
  const loop: number[] = []
  let current = start
  let previous = -1

  for (;;) {
    if (current === start && loop.length > 0) return loop
    if (visited.has(current)) return []
    visited.add(current)
    loop.push(current)

    const neighbours = adjacency.get(current)
    if (!neighbours || neighbours.length === 0) return []

    let next = -1
    for (const candidate of neighbours) {
      if (candidate !== previous) {
        next = candidate
        break
      }
    }
    if (next === -1) return []

    previous = current
    current = next
  }
}

/**
 * Simplify a closed loop. The cycle is split at the point farthest from the
 * first vertex so RDP sees two open chains instead of a zero-length chord.
 */
function simplifyLoop(
  loop: number[],
  keyWidth: number,
  left: number,
  top: number,
  pitchX: number,
  pitchY: number,
  toleranceMm: number,
): Float32Array | null {
  const count = loop.length
  const points = new Float64Array((count + 1) * 2)

  for (let i = 0; i < count; i++) {
    const key = loop[i]
    const kx = key % keyWidth
    const ky = Math.floor(key / keyWidth)
    points[i * 2] = left + ((kx - 1) * pitchX) / 2
    points[i * 2 + 1] = top - ((ky - 1) * pitchY) / 2
  }
  // Close the chain so RDP has an explicit endpoint.
  points[count * 2] = points[0]
  points[count * 2 + 1] = points[1]

  let far = 0
  let farthest = -1
  for (let i = 1; i < count; i++) {
    const dx = points[i * 2] - points[0]
    const dy = points[i * 2 + 1] - points[1]
    const distance = dx * dx + dy * dy
    if (distance > farthest) {
      farthest = distance
      far = i
    }
  }
  if (far === 0) return null

  const keep = new Uint8Array(count + 1)
  keep[0] = 1
  keep[far] = 1
  keep[count] = 1

  const toleranceSq = toleranceMm * toleranceMm
  rdp(points, 0, far, toleranceSq, keep)
  rdp(points, far, count, toleranceSq, keep)

  const simplified: number[] = []
  for (let i = 0; i < count; i++) {
    if (!keep[i]) continue
    const x = points[i * 2]
    const y = points[i * 2 + 1]
    const n = simplified.length
    if (n >= 2) {
      const dx = x - simplified[n - 2]
      const dy = y - simplified[n - 1]
      if (dx * dx + dy * dy < 1e-12) continue
    }
    simplified.push(x, y)
  }

  // Remove a duplicated final point if one survived.
  while (simplified.length >= 4) {
    const n = simplified.length
    const dx = simplified[0] - simplified[n - 2]
    const dy = simplified[1] - simplified[n - 1]
    if (dx * dx + dy * dy < 1e-12) simplified.length -= 2
    else break
  }

  if (simplified.length < 6) return null

  const area2 = signedArea2(simplified, simplified.length / 2)
  if (Math.abs(area2) < 1e-9) return null

  // Normalize all contours to clockwise (negative signed area, Y up).
  if (area2 > 0) {
    for (let i = 0, j = simplified.length - 2; i < j; i += 2, j -= 2) {
      const x = simplified[i]
      const y = simplified[i + 1]
      simplified[i] = simplified[j]
      simplified[i + 1] = simplified[j + 1]
      simplified[j] = x
      simplified[j + 1] = y
    }
  }

  return Float32Array.from(simplified)
}

function rdp(
  points: Float64Array,
  start: number,
  end: number,
  toleranceSq: number,
  keep: Uint8Array,
): void {
  const stack: number[] = [start, end]

  while (stack.length >= 2) {
    const to = stack.pop() as number
    const from = stack.pop() as number
    if (to - from < 2) continue

    const sx = points[from * 2]
    const sy = points[from * 2 + 1]
    const ex = points[to * 2]
    const ey = points[to * 2 + 1]
    const dx = ex - sx
    const dy = ey - sy
    const lengthSq = dx * dx + dy * dy

    let maxDistanceSq = -1
    let maxIndex = -1
    for (let i = from + 1; i < to; i++) {
      const px = points[i * 2]
      const py = points[i * 2 + 1]
      let distanceSq: number
      if (lengthSq <= 1e-18) {
        const ddx = px - sx
        const ddy = py - sy
        distanceSq = ddx * ddx + ddy * ddy
      } else {
        const cross = (px - sx) * dy - (py - sy) * dx
        distanceSq = (cross * cross) / lengthSq
      }
      if (distanceSq > maxDistanceSq) {
        maxDistanceSq = distanceSq
        maxIndex = i
      }
    }

    if (maxIndex !== -1 && maxDistanceSq > toleranceSq) {
      keep[maxIndex] = 1
      stack.push(from, maxIndex, maxIndex, to)
    }
  }
}

function signedArea2(points: ArrayLike<number>, count: number): number {
  let sum = 0
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count
    sum += points[i * 2] * points[next * 2 + 1] - points[next * 2] * points[i * 2 + 1]
  }
  return sum
}

/** Closed contour perimeter in millimetres. */
export function contourPerimeter(contour: Float32Array): number {
  const count = contour.length / 2
  if (count < 2) return 0
  let length = 0
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count
    length += Math.hypot(
      contour[next * 2] - contour[i * 2],
      contour[next * 2 + 1] - contour[i * 2 + 1],
    )
  }
  return length
}
