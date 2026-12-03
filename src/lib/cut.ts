import { contourPerimeter } from './trace'

export interface CutPathSummary {
  /** Total cut distance across every pass, in millimetres. */
  burnLengthMm: number
  /** Travel needed to reach each contour start (plus optional park), in mm. */
  travelLengthMm: number
  /** Laser on/off transitions, used by the time estimate. */
  toggles: number
  /** Unique simplified contour points (not multiplied by passes). */
  pointCount: number
  /** Position after the last cut, in bed millimetres. */
  endX: number
  endY: number
}

/**
 * Measure the cut block exactly the way `buildGcode` emits it.
 *
 * Each contour is a closed loop: travel to its first point, burn around the
 * perimeter, finish back at the first point. Passes repeat the whole block.
 */
export function measureCutPath(
  contours: ReadonlyArray<Float32Array>,
  passes: number,
  startX: number,
  startY: number,
  returnToOrigin = false,
): CutPathSummary {
  const safePasses = Math.max(1, Math.round(passes))
  let burnLengthMm = 0
  let travelLengthMm = 0
  let toggles = 0
  let pointCount = 0
  let cursorX = startX
  let cursorY = startY

  for (const contour of contours) {
    const count = Math.floor(contour.length / 2)
    if (count < 3) continue
    pointCount += count
    burnLengthMm += contourPerimeter(contour) * safePasses
    toggles += 2 * safePasses
  }

  for (let pass = 0; pass < safePasses; pass++) {
    for (const contour of contours) {
      const count = Math.floor(contour.length / 2)
      if (count < 3) continue

      const x = contour[0]
      const y = contour[1]
      if (x !== cursorX || y !== cursorY) {
        travelLengthMm += Math.hypot(x - cursorX, y - cursorY)
      }
      cursorX = x
      cursorY = y
    }
  }

  if (returnToOrigin) {
    travelLengthMm += Math.hypot(cursorX, cursorY)
    cursorX = 0
    cursorY = 0
  }

  return { burnLengthMm, travelLengthMm, toggles, pointCount, endX: cursorX, endY: cursorY }
}
