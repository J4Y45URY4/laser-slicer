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

/** Choose entry vertices for a fixed cut order. A closed contour exits where it enters. */
export function optimizeCutEntries(
  contours: ReadonlyArray<Float32Array>,
  {
    passes,
    startX,
    startY,
    hopDistance = 0,
  }: {
    passes: number
    startX: number
    startY: number
    /** Equivalent XY travel distance for the two Z moves around a contour approach. */
    hopDistance?: number
  },
): Float32Array[] {
  const paths = contours.filter((contour) => contour.length >= 6)
  const entries = new Uint32Array(paths.length)
  const count = paths.length
  function approach(x: number, y: number, previousX: number, previousY: number) {
    const distance = Math.hypot(x - previousX, y - previousY)
    return distance === 0 ? 0 : distance + hopDistance
  }

  // Each changed vertex reduces the same total cost, including all passes
  // and the return to park. Limit the number of sweeps on complex jobs.
  for (let sweep = 0; sweep < 4; sweep++) {
    let changed = false
    for (let step = 0; step < count; step++) {
      const i = sweep % 2 === 0 ? step : count - 1 - step
      const prev = (i + count - 1) % count
      const next = (i + 1) % count
      const path = paths[i]
      const prevX = paths[prev][entries[prev]]
      const prevY = paths[prev][entries[prev] + 1]
      const nextX = paths[next][entries[next]]
      const nextY = paths[next][entries[next] + 1]
      const toPrev = i === 0 ? passes - 1 : passes
      const toNext = i === count - 1 ? passes - 1 : passes

      function score(p: number) {
        const x = path[p]
        const y = path[p + 1]
        let cost =
          count > 1
            ? toPrev * approach(x, y, prevX, prevY) + toNext * approach(x, y, nextX, nextY)
            : 0
        if (i === 0) cost += approach(x, y, startX, startY)
        if (i === count - 1) cost += Math.hypot(x, y)
        return cost
      }
      let best = entries[i]
      let bestCost = score(best)
      for (let p = 0; p + 1 < path.length; p += 2) {
        const cost = score(p)
        if (cost < bestCost - 1e-9) {
          best = p
          bestCost = cost
        }
      }
      if (best !== entries[i]) {
        changed = true
        entries[i] = best
      }
    }
    if (!changed) break
  }

  return paths.map((path, i) => {
    const start = entries[i]
    if (!start) return path
    const rotated = new Float32Array(path.length)
    rotated.set(path.subarray(start))
    rotated.set(path.subarray(0, start), path.length - start)
    return rotated
  })
}
