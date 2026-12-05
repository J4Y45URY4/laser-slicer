import type { PlacementRect } from './types'

export interface RasterSegment {
  /** Bed Y of the scan line, millimetres. */
  y: number
  /** Other Y endpoint for a vertical run. */
  yEnd?: number
  /** Left edge of the burn run, millimetres. */
  xStart: number
  /** Right edge of the burn run, millimetres. */
  xEnd: number
  /** Quantized ink level (1..levels-1). */
  level: number
  /** Effective power for this run, 0..100. */
  powerPct: number
  /** Optional burn feed override for the artwork surface. */
  feedMmMin?: number
  /** True when traversing from the second endpoint to the first. */
  reverse: boolean
}

export interface RasterPathOptions {
  dotPitchMm: number
  lineSpacingMm: number
  levels: number
  powerPct: number
  minPowerPct: number
  /** Allow either scan direction along an occupied line. */
  serpentine: boolean
  /**
   * Include the final park move back to the origin in `travelLengthMm`.
   * Set false when a cut block follows and will supply its own travel.
   */
  returnToOrigin?: boolean
  start?: { x: number; y: number }
  axis?: 'x' | 'y'
  /** Score the travel to the next operation without adding a move to this path. */
  finish?: { x: number; y: number }
  /** Exclude runs whose power rounds to zero on the selected controller. */
  minimumCommandPower?: number
}

export interface RasterPath {
  segments: RasterSegment[]
  burnLengthMm: number
  travelLengthMm: number
  /** Position after the last burn run, in bed millimetres. */
  endX: number
  endY: number
}

/**
 * Map a dithered level to a machine power percentage.
 * Binary modes use the full configured power; grayscale scales linearly and
 * drops levels below the minimum power threshold.
 */
export function powerForLevel(
  level: number,
  levels: number,
  basePowerPct: number,
  minPowerPct: number,
): number {
  if (level <= 0) return 0
  const safeLevels = Math.max(2, Math.round(levels))
  const t = Math.min(1, level / (safeLevels - 1))
  const power = basePowerPct * t
  return power + 1e-9 < minPowerPct ? 0 : power
}

export function rasterEndpoints(segment: RasterSegment) {
  const otherY = segment.yEnd ?? segment.y
  return segment.reverse
    ? { startX: segment.xEnd, startY: otherY, endX: segment.xStart, endY: segment.y }
    : { startX: segment.xStart, startY: segment.y, endX: segment.xEnd, endY: otherY }
}

/** Compare models based on actual burn length, laser-off travel and on/off transitions. */
export function optimizeRasterPath(
  data: Uint8Array,
  cols: number,
  rows: number,
  rect: PlacementRect,
  options: RasterPathOptions,
  rates: { burnFeed: number; travelFeed: number; switchSeconds: number },
): RasterPath {
  function time(path: ScanResult) {
    const exit =
      options.returnToOrigin === false && options.finish
        ? Math.hypot(path.endX - options.finish.x, path.endY - options.finish.y)
        : 0
    return (
      (60 * path.burnLengthMm) / rates.burnFeed +
      (60 * (path.travelLengthMm + exit)) / rates.travelFeed +
      2 * path.runCount * rates.switchSeconds
    )
  }
  let axis = options.axis ?? 'x'
  let result = scanRaster(data, cols, rows, rect, { ...options, axis }, false, true)
  if (!options.axis) {
    const vertical = scanRaster(data, cols, rows, rect, { ...options, axis: 'y' }, false, true)
    if (time(vertical) < time(result)) {
      axis = 'y'
      result = vertical
    }
  }
  return scanRaster(data, cols, rows, rect, { ...options, axis }, true, true, result.lines)
}

/**
 * Collapse a dithered grid into horizontal burn runs. Cells with the same
 * level merge into one move; zero (and below-min-power) cells become gaps.
 */
export function buildRasterPath(
  data: Uint8Array,
  cols: number,
  rows: number,
  rect: PlacementRect,
  options: RasterPathOptions,
): RasterPath {
  return scanRaster(data, cols, rows, rect, options, true)
}

interface ScanLine {
  row: number
  left: number
  right: number
  y: number
  edges: [number, number]
  direction?: 0 | 1
}

interface ScanResult extends RasterPath {
  runCount: number
  lines: ScanLine[]
}

type ScanPoint = { x: number; y: number }

/** Two states per line: arrive at its left end or its right end. */
function shortestSweep(lines: ScanLine[], start: ScanPoint, finish?: ScanPoint) {
  if (!lines.length) return { lines, travel: 0 }
  const prior = new Uint8Array(lines.length * 2)
  let costs = lines[0].edges.map((edge) => Math.hypot(edge - start.x, lines[0].y - start.y))
  for (let i = 1; i < lines.length; i++) {
    const previous = lines[i - 1]
    const line = lines[i]
    const deltaY = line.y - previous.y
    costs = line.edges.map((edge, direction) => {
      const leftFirst = costs[0] + Math.hypot(edge - previous.edges[1], deltaY)
      const rightFirst = costs[1] + Math.hypot(edge - previous.edges[0], deltaY)
      prior[2 * i + direction] = leftFirst <= rightFirst ? 0 : 1
      return Math.min(leftFirst, rightFirst)
    })
  }
  const last = lines[lines.length - 1]
  if (finish)
    costs = costs.map(
      (cost, direction) =>
        cost + Math.hypot(last.edges[1 - direction] - finish.x, last.y - finish.y),
    )
  let direction: 0 | 1 = costs[0] <= costs[1] ? 0 : 1
  const travel = costs[direction]
  const plan = new Array<ScanLine>(lines.length)
  for (let i = lines.length - 1; i >= 0; i--) {
    plan[i] = { ...lines[i], direction }
    direction = prior[2 * i + direction] === 0 ? 0 : 1
  }
  return { lines: plan, travel }
}

function scanRaster(
  data: Uint8Array,
  cols: number,
  rows: number,
  rect: PlacementRect,
  options: RasterPathOptions,
  collect: boolean,
  optimize = false,
  plannedLines?: ScanLine[],
): ScanResult {
  const vertical = options.axis === 'y'
  const scanRect = vertical
    ? {
        x0: -rect.y0 - rect.heightMm,
        y0: -rect.x0 - rect.widthMm,
        widthMm: rect.heightMm,
        heightMm: rect.widthMm,
      }
    : rect
  const scanCols = vertical ? rows : cols
  const scanRows = vertical ? cols : rows
  const pitch = Math.max(0.01, vertical ? options.lineSpacingMm : options.dotPitchMm)
  const spacing = Math.max(0.01, vertical ? options.dotPitchMm : options.lineSpacingMm)
  const startX = options.start?.x ?? 0
  const startY = options.start?.y ?? 0
  function sample(row: number, col: number) {
    return data[vertical ? col * cols + row : row * cols + col]
  }
  const levels = Math.max(2, Math.round(options.levels))
  const segments: RasterSegment[] = []

  const powerByLevel = new Float32Array(levels)
  for (let level = 1; level < levels; level++) {
    const power = powerForLevel(level, levels, options.powerPct, options.minPowerPct)
    if (power >= (options.minimumCommandPower ?? 0)) powerByLevel[level] = power
  }

  const rectRight = scanRect.x0 + scanRect.widthMm
  const rectTop = scanRect.y0 + scanRect.heightMm

  const toScanPoint = ({ x, y }: ScanPoint) => (vertical ? { x: -y, y: -x } : { x, y })
  let lines = plannedLines ?? []
  if (!plannedLines) {
    for (let row = 0; row < scanRows; row++) {
      // Grid row zero is at the high-Y edge. Centre even the final partial cell.
      const topEdge = Math.max(scanRect.y0, rectTop - row * spacing)
      const bottomEdge = Math.max(scanRect.y0, rectTop - (row + 1) * spacing)
      const y = (topEdge + bottomEdge) / 2
      let left = 0
      while (left < scanCols && !(powerByLevel[sample(row, left)] > 0)) left++
      if (left === scanCols) continue
      let right = scanCols - 1
      while (right > left && !(powerByLevel[sample(row, right)] > 0)) right--
      const startEdge = scanRect.x0 + left * pitch
      const endEdge = Math.min(rectRight, scanRect.x0 + (right + 1) * pitch)
      if (startEdge < endEdge) lines.push({ row, left, right, y, edges: [startEdge, endEdge] })
    }
    if (optimize && options.serpentine) {
      const start = toScanPoint({ x: startX, y: startY })
      const exit = options.returnToOrigin !== false ? { x: 0, y: 0 } : options.finish
      const finish = exit ? toScanPoint(exit) : undefined
      const forward = shortestSweep(lines, start, finish)
      const backward = shortestSweep([...lines].reverse(), start, finish)
      lines = backward.travel < forward.travel ? backward.lines : forward.lines
    }
  }

  let burnLengthMm = 0
  let travelLengthMm = 0
  let cursorX = startX
  let cursorY = startY
  let runCount = 0
  let previousDirection = -1
  let previousEndX: number | null = options.start ? (vertical ? -startY : startX) : null
  for (const line of lines) {
    const { row, left, right, y, edges } = line
    let direction = 1
    if (line.direction !== undefined) {
      direction = line.direction === 0 ? 1 : -1
    } else if (options.serpentine && previousEndX !== null) {
      const [leftEdge, rightEdge] = edges
      const toLeft = Math.abs(previousEndX - leftEdge)
      const toRight = Math.abs(previousEndX - rightEdge)
      direction = toLeft === toRight ? -previousDirection : toLeft < toRight ? 1 : -1
    }

    const segmentCount = runCount
    let rowEnd = 0
    const rowLength = right - left + 1
    const firstCol = direction === 1 ? left : right
    let step = 0
    while (step < rowLength) {
      const col = firstCol + direction * step
      const level = sample(row, col)
      const power = level > 0 && level < levels ? powerByLevel[level] : 0

      if (power <= 0) {
        step++
        continue
      }

      const runStart = step
      step++
      while (step < rowLength) {
        const nextCol = firstCol + direction * step
        const nextLevel = sample(row, nextCol)
        const nextPower = nextLevel > 0 && nextLevel < levels ? powerByLevel[nextLevel] : 0
        if (nextLevel !== level || nextPower <= 0) break
        step++
      }
      const runEnd = step - 1

      const colA = firstCol + direction * runStart
      const colB = firstCol + direction * runEnd
      const leftCol = Math.min(colA, colB)
      const rightCol = Math.max(colA, colB)

      const xStart = scanRect.x0 + leftCol * pitch
      const xEnd = Math.min(rectRight, scanRect.x0 + (rightCol + 1) * pitch)
      if (xEnd <= xStart) continue

      const reverse = direction === -1
      const from = reverse ? xEnd : xStart
      const to = reverse ? xStart : xEnd
      const fromX = vertical ? -y : from
      const fromY = vertical ? -from : y
      const toX = vertical ? -y : to
      const toY = vertical ? -to : y
      travelLengthMm += Math.hypot(fromX - cursorX, fromY - cursorY)
      burnLengthMm += xEnd - xStart
      cursorX = toX
      cursorY = toY
      rowEnd = to
      runCount++
      if (collect) {
        segments.push(
          vertical
            ? { y: -xStart, yEnd: -xEnd, xStart: -y, xEnd: -y, level, powerPct: power, reverse }
            : { y, xStart, xEnd, level, powerPct: power, reverse },
        )
      }
    }
    if (runCount > segmentCount) {
      previousEndX = rowEnd
      previousDirection = direction
    }
  }

  if (options.returnToOrigin !== false) {
    travelLengthMm += Math.hypot(cursorX, cursorY)
    cursorX = 0
    cursorY = 0
  }

  return { segments, burnLengthMm, travelLengthMm, endX: cursorX, endY: cursorY, runCount, lines }
}
