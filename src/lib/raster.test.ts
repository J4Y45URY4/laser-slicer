import { describe, expect, it } from 'vitest'
import {
  buildRasterPath,
  optimizeRasterPath,
  rasterEndpoints,
  powerForLevel,
  type RasterPathOptions,
} from './raster'
import type { PlacementRect } from './types'

const RECT: PlacementRect = { x0: 10, y0: 20, widthMm: 4, heightMm: 1 }

function options(patch: Partial<RasterPathOptions> = {}): RasterPathOptions {
  return {
    dotPitchMm: 1,
    lineSpacingMm: 1,
    levels: 2,
    powerPct: 100,
    minPowerPct: 0,
    serpentine: true,
    ...patch,
  }
}

describe('powerForLevel', () => {
  it('uses full power for the top binary level', () => {
    expect(powerForLevel(1, 2, 60, 0)).toBe(60)
  })

  it('scales grayscale levels linearly', () => {
    expect(powerForLevel(1, 5, 100, 0)).toBe(25)
    expect(powerForLevel(2, 5, 100, 0)).toBe(50)
    expect(powerForLevel(4, 5, 100, 0)).toBe(100)
  })

  it('returns zero for level zero', () => {
    expect(powerForLevel(0, 16, 80, 0)).toBe(0)
  })

  it('drops levels below the minimum power', () => {
    expect(powerForLevel(1, 5, 100, 30)).toBe(0)
    expect(powerForLevel(2, 5, 100, 30)).toBe(50)
  })
})

describe('buildRasterPath', () => {
  it('merges consecutive burning cells into one run', () => {
    const path = buildRasterPath(Uint8Array.from([1, 1, 1, 0]), 4, 1, RECT, options())
    expect(path.segments).toHaveLength(1)
    expect(path.segments[0]).toMatchObject({ xStart: 10, xEnd: 13, reverse: false })
    expect(path.segments[0].y).toBeCloseTo(20.5)
  })

  it('splits runs separated by a gap', () => {
    const path = buildRasterPath(Uint8Array.from([1, 1, 0, 1]), 4, 1, RECT, options())
    expect(path.segments.map((segment) => [segment.xStart, segment.xEnd])).toEqual([
      [10, 12],
      [13, 14],
    ])
  })

  it('maps grid row zero to the high-Y edge of the rect', () => {
    const rect: PlacementRect = { x0: 0, y0: 10, widthMm: 2, heightMm: 2 }
    const data = Uint8Array.from([1, 1, 1, 1])
    const path = buildRasterPath(data, 2, 2, rect, options())
    expect(path.segments[0].y).toBeCloseTo(11.5)
    expect(path.segments[1].y).toBeCloseTo(10.5)
  })

  it('engraves the next active row on the way back after a blank row', () => {
    const rect = { ...RECT, heightMm: 3 }
    const data = Uint8Array.from([1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1])
    const bidirectional = buildRasterPath(data, 4, 3, rect, options({ returnToOrigin: false }))
    const oneWay = buildRasterPath(
      data,
      4,
      3,
      rect,
      options({ serpentine: false, returnToOrigin: false }),
    )
    expect(bidirectional.segments.map(({ reverse }) => reverse)).toEqual([false, true])
    expect(bidirectional.segments.map(({ y }) => y)).toEqual([22.5, 20.5])
    expect(bidirectional.travelLengthMm).toBeCloseTo(Math.hypot(10, 22.5) + 2)
    expect(bidirectional.travelLengthMm).toBeLessThan(oneWay.travelLengthMm)
    expect(bidirectional.burnLengthMm).toBe(oneWay.burnLengthMm)
  })

  it('starts a sparse row from the nearest end of its artwork', () => {
    const rect = { x0: 0, y0: 0, widthMm: 8, heightMm: 2 }
    const path = buildRasterPath(
      Uint8Array.from([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1]),
      8,
      2,
      rect,
      options({ returnToOrigin: false }),
    )
    expect(path.segments.map(({ xStart, xEnd, reverse }) => [xStart, xEnd, reverse])).toEqual([
      [0, 2, false],
      [5, 6, false],
      [7, 8, false],
    ])
  })

  it('keeps every row left-to-right when bidirectional engraving is off', () => {
    const data = Uint8Array.from([1, 1, 1, 1, 1, 1, 1, 1])
    const path = buildRasterPath(data, 4, 2, RECT, options({ serpentine: false }))
    expect(path.segments.map(({ reverse }) => reverse)).toEqual([false, false])
  })

  it('drops grayscale levels below the minimum power', () => {
    const data = Uint8Array.from([1, 2, 3, 4])
    const path = buildRasterPath(
      data,
      4,
      1,
      RECT,
      options({ levels: 5, powerPct: 100, minPowerPct: 30 }),
    )
    // Level 1 (25%) is below the 30% floor, so the run starts at column 1.
    expect(path.segments).toHaveLength(3)
    expect(path.segments[0]).toMatchObject({ xStart: 11, xEnd: 12, level: 2, powerPct: 50 })
    expect(path.segments[1]).toMatchObject({ level: 3, powerPct: 75 })
    expect(path.segments[2]).toMatchObject({ level: 4, powerPct: 100 })
  })

  it('computes burn and travel length across runs', () => {
    const path = buildRasterPath(
      Uint8Array.from([1, 1]),
      2,
      1,
      { x0: 0, y0: 0, widthMm: 2, heightMm: 1 },
      options(),
    )
    expect(path.burnLengthMm).toBeCloseTo(2)
    // Travel from home (0,0) to the run start (0,0.5), then back home (2,0.5).
    expect(path.travelLengthMm).toBeCloseTo(0.5 + Math.hypot(2, 0.5))
  })

  it('can leave the head at the last run for a following cut block', () => {
    const path = buildRasterPath(
      Uint8Array.from([1, 1]),
      2,
      1,
      { x0: 0, y0: 0, widthMm: 2, heightMm: 1 },
      options({ returnToOrigin: false }),
    )
    expect(path.travelLengthMm).toBeCloseTo(0.5)
    expect(path.endX).toBeCloseTo(2)
    expect(path.endY).toBeCloseTo(0.5)
  })

  it('returns an empty path for an empty grid', () => {
    const path = buildRasterPath(new Uint8Array(0), 0, 0, RECT, options())
    expect(path.segments).toEqual([])
    expect(path.burnLengthMm).toBe(0)
    expect(path.travelLengthMm).toBe(0)
  })

  it('never emits runs outside the placement rect', () => {
    const rect: PlacementRect = { x0: 5, y0: 5, widthMm: 2.5, heightMm: 1 }
    const path = buildRasterPath(Uint8Array.from([1, 1, 1]), 3, 1, rect, options({ dotPitchMm: 1 }))
    expect(path.segments[0].xStart).toBeGreaterThanOrEqual(rect.x0)
    expect(path.segments[0].xEnd).toBeLessThanOrEqual(rect.x0 + rect.widthMm)
  })
})

describe('scan direction optimization', () => {
  const rect = { x0: 1, y0: 1, widthMm: 4, heightMm: 4 }
  const rates = { burnFeed: 1000, travelFeed: 3000, switchSeconds: 0.15 }

  it('chooses one vertical run for a vertical stripe and preserves its physical length', () => {
    const grid = Uint8Array.from([0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0])
    const path = optimizeRasterPath(grid, 4, 4, rect, options({ returnToOrigin: false }), rates)
    expect(path.segments).toHaveLength(1)
    const move = rasterEndpoints(path.segments[0])
    expect(move.startX).toBe(2.5)
    expect(move.endX).toBe(2.5)
    expect(Math.abs(move.endY - move.startY)).toBe(4)
    expect(path.burnLengthMm).toBe(4)
  })

  it('keeps a horizontal stripe horizontal and does not span a white gap', () => {
    const grid = Uint8Array.from([1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    const path = optimizeRasterPath(grid, 4, 4, rect, options(), rates)
    expect(path.segments).toHaveLength(2)
    expect(path.segments.every((segment) => segment.yEnd === undefined)).toBe(true)
    expect(path.burnLengthMm).toBe(3)
  })
})

describe('shortest scan sweep', () => {
  it('looks ahead and chooses the sweep direction with the least travel to the next operation', () => {
    const rect = { x0: 0, y0: 0, widthMm: 8, heightMm: 3 }
    const grid = Uint8Array.from([
      1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0,
    ])
    const finish = { x: 8, y: 3 }
    const settings = options({ axis: 'x', start: { x: 0, y: 0 }, finish, returnToOrigin: false })
    const rates = { burnFeed: 1500, travelFeed: 4000, switchSeconds: 0.15 }
    const previous = buildRasterPath(grid, 8, 3, rect, settings)
    const chosen = optimizeRasterPath(grid, 8, 3, rect, settings, rates)
    const travel = (path: typeof chosen) =>
      path.travelLengthMm + Math.hypot(path.endX - finish.x, path.endY - finish.y)
    expect(chosen.segments.map((segment) => segment.y)).toEqual([0.5, 1.5, 2.5])
    expect(chosen.segments.map((segment) => segment.reverse)).toEqual([false, true, false])
    expect(travel(chosen)).toBeCloseTo(0.5 + Math.hypot(3, 1) + 1 + Math.hypot(5, 0.5))
    expect(travel(chosen)).toBeLessThan(travel(previous))
    expect(chosen.burnLengthMm).toBe(previous.burnLengthMm)
    expect(
      chosen.segments
        .map((segment) => [segment.y, segment.xStart, segment.xEnd, segment.powerPct])
        .reverse(),
    ).toEqual(
      previous.segments.map((segment) => [
        segment.y,
        segment.xStart,
        segment.xEnd,
        segment.powerPct,
      ]),
    )
  })
})
