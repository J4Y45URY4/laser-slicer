import type { PlacementRect } from './types'

export interface RasterSegment {
  /** Bed Y of the scan line, millimetres. */
  y: number
  /** Left edge of the burn run, millimetres. */
  xStart: number
  /** Right edge of the burn run, millimetres. */
  xEnd: number
  /** Quantized ink level (1..levels-1). */
  level: number
  /** Effective power for this run, 0..100. */
  powerPct: number
  /** True when the run is traversed right-to-left. */
  reverse: boolean
}

export interface RasterPathOptions {
  dotPitchMm: number
  lineSpacingMm: number
  levels: number
  powerPct: number
  minPowerPct: number
  serpentine: boolean
  /**
   * Include the final park move back to the origin in `travelLengthMm`.
   * Set false when a cut block follows and will supply its own travel.
   */
  returnToOrigin?: boolean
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
  const pitch = Math.max(0.01, options.dotPitchMm)
  const spacing = Math.max(0.01, options.lineSpacingMm)
  const levels = Math.max(2, Math.round(options.levels))
  const segments: RasterSegment[] = []

  const powerByLevel = new Float32Array(levels)
  for (let level = 1; level < levels; level++) {
    powerByLevel[level] = powerForLevel(
      level,
      levels,
      options.powerPct,
      options.minPowerPct,
    )
  }

  const rectRight = rect.x0 + rect.widthMm
  const rectTop = rect.y0 + rect.heightMm

  for (let row = 0; row < rows; row++) {
    const direction = options.serpentine && (row & 1) === 1 ? -1 : 1
    // Grid row 0 is the top of the image, which is the high-Y edge of the
    // placement rect. Matching the preview requires flipping row order here.
    const y = Math.min(rectTop, Math.max(rect.y0, rectTop - (row + 0.5) * spacing))
    const rowOffset = row * cols

    let step = 0
    while (step < cols) {
      const col = direction === 1 ? step : cols - 1 - step
      const level = data[rowOffset + col]
      const power = level > 0 && level < levels ? powerByLevel[level] : 0

      if (power <= 0) {
        step++
        continue
      }

      const runStart = step
      step++
      while (step < cols) {
        const nextCol = direction === 1 ? step : cols - 1 - step
        const nextLevel = data[rowOffset + nextCol]
        const nextPower = nextLevel > 0 && nextLevel < levels ? powerByLevel[nextLevel] : 0
        if (nextLevel !== level || nextPower <= 0) break
        step++
      }
      const runEnd = step - 1

      const colA = direction === 1 ? runStart : cols - 1 - runStart
      const colB = direction === 1 ? runEnd : cols - 1 - runEnd
      const leftCol = Math.min(colA, colB)
      const rightCol = Math.max(colA, colB)

      const xStart = rect.x0 + leftCol * pitch
      const xEnd = Math.min(rectRight, rect.x0 + (rightCol + 1) * pitch)
      if (xEnd <= xStart) continue

      segments.push({
        y,
        xStart,
        xEnd,
        level,
        powerPct: power,
        reverse: direction === -1,
      })
    }
  }

  let burnLengthMm = 0
  let travelLengthMm = 0
  let cursorX = 0
  let cursorY = 0

  for (const segment of segments) {
    const startX = segment.reverse ? segment.xEnd : segment.xStart
    travelLengthMm += Math.hypot(startX - cursorX, segment.y - cursorY)
    burnLengthMm += segment.xEnd - segment.xStart
    cursorX = segment.reverse ? segment.xStart : segment.xEnd
    cursorY = segment.y
  }

  if (options.returnToOrigin !== false) {
    travelLengthMm += Math.hypot(cursorX, cursorY)
    cursorX = 0
    cursorY = 0
  }

  return { segments, burnLengthMm, travelLengthMm, endX: cursorX, endY: cursorY }
}
