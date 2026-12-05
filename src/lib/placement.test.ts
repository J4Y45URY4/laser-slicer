import { describe, expect, it } from 'vitest'
import {
  artworkFrame,
  artworkGeometry,
  computeGridSize,
  rotatePlacement,
  formatBytes,
  formatDuration,
  placementOverflow,
  resolvePlacement,
  suggestWidthMm,
} from './placement'
import type { BedSettings, Placement } from './types'

const bed: BedSettings = { widthMm: 220, heightMm: 220 }
const image = { width: 200, height: 100 }

function placement(patch: Partial<Placement> = {}): Placement {
  return {
    anchor: 'center',
    widthMm: 100,
    offsetXMm: 0,
    offsetYMm: 0,
    rotationDeg: 0,
    ...patch,
  }
}

describe('resolvePlacement', () => {
  it('centres a 2:1 image on the bed', () => {
    expect(resolvePlacement(bed, placement(), image)).toEqual({
      x0: 60,
      y0: 85,
      widthMm: 100,
      heightMm: 50,
    })
  })

  it('swaps dimensions for a 90 degree rotation', () => {
    expect(resolvePlacement(bed, placement({ rotationDeg: 90 }), image)).toEqual({
      x0: 85,
      y0: 60,
      widthMm: 50,
      heightMm: 100,
    })
  })

  it('fits an arbitrary clockwise rotation and keeps the centre fixed', () => {
    const start = placement({ anchor: 'front-left', offsetXMm: 10, offsetYMm: 15 })
    const rotated = rotatePlacement(start, image, 405)
    const rect = resolvePlacement(bed, rotated, image)!
    expect(rotated.rotationDeg).toBe(45)
    expect(rect.widthMm).toBeCloseTo(150 / Math.sqrt(2))
    expect(rect.heightMm).toBeCloseTo(rect.widthMm)
    expect(rect.x0 + rect.widthMm / 2).toBeCloseTo(60)
    expect(rect.y0 + rect.heightMm / 2).toBeCloseTo(40)
    const frame = artworkFrame(rect, artworkGeometry(rotated, image))
    expect(Math.hypot(frame[2] - frame[0], frame[3] - frame[1])).toBeCloseTo(50)
    expect(Math.hypot(frame[4] - frame[2], frame[5] - frame[3])).toBeCloseTo(100)
  })

  it('anchors to the front-left and applies offsets', () => {
    expect(
      resolvePlacement(
        bed,
        placement({ anchor: 'front-left', offsetXMm: 10, offsetYMm: 5 }),
        image,
      ),
    ).toEqual({ x0: 10, y0: 5, widthMm: 100, heightMm: 50 })
  })

  it('returns null without a source image', () => {
    expect(resolvePlacement(bed, placement(), null)).toBeNull()
  })
})

describe('placementOverflow', () => {
  it('reports how far a placement leaves the bed', () => {
    const rect = resolvePlacement(bed, placement({ widthMm: 200, offsetXMm: 20 }), image)
    const overflow = placementOverflow(rect, bed)
    expect(overflow?.right).toBe(10)
    expect(overflow?.left).toBe(0)
    expect(overflow?.total).toBe(10)
  })

  it('is null when the placement fits', () => {
    expect(placementOverflow(resolvePlacement(bed, placement(), image), bed)).toBeNull()
  })
})

describe('computeGridSize', () => {
  it('derives columns and rows from physical pitch', () => {
    const rect = resolvePlacement(bed, placement({ widthMm: 100 }), image)
    const grid = computeGridSize(rect, { dotPitchMm: 0.15, lineSpacingMm: 0.25 })
    expect(grid).toEqual({
      cols: 667,
      rows: 200,
      cells: 133_400,
      widthMm: 100,
      heightMm: 50,
    })
  })

  it('never returns zero rows or columns', () => {
    const grid = computeGridSize(
      { x0: 0, y0: 0, widthMm: 0.01, heightMm: 0.01 },
      {
        dotPitchMm: 5,
        lineSpacingMm: 5,
      },
    )
    expect(grid?.cols).toBe(1)
    expect(grid?.rows).toBe(1)
  })
})

describe('suggestWidthMm', () => {
  it('fits a wide image inside the bed with a margin', () => {
    expect(suggestWidthMm(bed, { width: 200, height: 100 })).toBe(154)
  })

  it('limits tall images by bed height', () => {
    expect(suggestWidthMm(bed, { width: 100, height: 200 })).toBe(77)
  })
})

describe('formatters', () => {
  it('formats durations', () => {
    expect(formatDuration(0)).toBe('—')
    expect(formatDuration(5)).toBe('5s')
    expect(formatDuration(65)).toBe('1m 05s')
    expect(formatDuration(3725)).toBe('1h 02m')
  })

  it('formats byte sizes', () => {
    expect(formatBytes(0)).toBe('—')
    expect(formatBytes(900)).toBe('900 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.00 MB')
  })
})
