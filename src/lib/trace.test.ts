import { describe, expect, it } from 'vitest'
import { buildCutMask, contourPerimeter, traceCutContours } from './trace'
import type { PlacementRect } from './types'

const PITCH = 0.2

function rectFor(cols: number, rows: number): PlacementRect {
  return { x0: 10, y0: 20, widthMm: cols * PITCH, heightMm: rows * PITCH }
}

/** 0 = cut (dark), 1 = paper (white). */
function paper(cols: number, rows: number): Float32Array {
  return new Float32Array(cols * rows).fill(1)
}

function fillCircle(
  data: Float32Array,
  cols: number,
  rows: number,
  cx: number,
  cy: number,
  radius: number,
): void {
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      if (dx * dx + dy * dy <= radius * radius) data[y * cols + x] = 0
    }
  }
}

function fillRect(
  data: Float32Array,
  cols: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): void {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) data[y * cols + x] = 0
  }
}

function signedArea(contour: Float32Array): number {
  let sum = 0
  const count = contour.length / 2
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count
    sum += contour[i * 2] * contour[next * 2 + 1] - contour[next * 2] * contour[i * 2 + 1]
  }
  return sum / 2
}

describe('rotation coverage', () => {
  it('excludes the empty corners even when cuts are inverted', () => {
    const lum = Float32Array.from([1, 1, 0, 1])
    expect(Array.from(buildCutMask(lum, 128, true, Uint8Array.from([0, 1, 1, 0])))).toEqual([
      0, 1, 0, 0,
    ])
  })
})

describe('buildCutMask', () => {
  it('marks pixels darker than the threshold', () => {
    const luminance = Float32Array.from([0, 0.2, 0.4, 0.8, 1])
    const mask = buildCutMask(luminance, 96, false)
    expect([...mask]).toEqual([1, 1, 0, 0, 0])
  })

  it('inverts the mask when asked', () => {
    const luminance = Float32Array.from([0, 0.2, 0.4, 0.8, 1])
    const mask = buildCutMask(luminance, 96, true)
    expect([...mask]).toEqual([0, 0, 1, 1, 1])
  })
})

describe('traceCutContours', () => {
  it('traces a filled square into one clockwise, closed contour', () => {
    const cols = 20
    const rows = 20
    const data = paper(cols, rows)
    fillRect(data, cols, 6, 6, 13, 13)

    const result = traceCutContours(data, cols, rows, rectFor(cols, rows), {
      threshold: 128,
      invert: false,
      simplifyMm: 0.001,
      minLengthMm: 0,
    })

    expect(result.contours).toHaveLength(1)
    const contour = result.contours[0]
    // Marching squares chamfers each convex corner by half a cell.
    expect(contour.length / 2).toBe(8)
    expect(signedArea(contour)).toBeLessThan(0)

    // The 8x8 pixel block is 1.6 x 1.6 mm at 0.2 mm per cell, minus the
    // four half-cell corner triangles.
    const area = Math.abs(signedArea(contour))
    expect(area).toBeGreaterThan(1.6 * 1.6 - 0.03)
    expect(area).toBeLessThan(1.6 * 1.6)

    const xs: number[] = []
    const ys: number[] = []
    for (let i = 0; i < contour.length; i += 2) {
      xs.push(contour[i])
      ys.push(contour[i + 1])
    }
    expect(Math.min(...xs)).toBeCloseTo(10 + 6 * PITCH, 5)
    expect(Math.max(...xs)).toBeCloseTo(10 + 14 * PITCH, 5)
    expect(Math.min(...ys)).toBeCloseTo(20 + (20 - 14) * PITCH, 5)
    expect(Math.max(...ys)).toBeCloseTo(20 + (20 - 6) * PITCH, 5)
  })

  it('traces a circle within 0.2 mm of its true radius', () => {
    const cols = 80
    const rows = 80
    const data = paper(cols, rows)
    const radiusPx = 20
    fillCircle(data, cols, rows, 40, 40, radiusPx)

    const result = traceCutContours(data, cols, rows, rectFor(cols, rows), {
      threshold: 128,
      invert: false,
      simplifyMm: 0.02,
      minLengthMm: 0,
    })

    expect(result.contours).toHaveLength(1)
    const contour = result.contours[0]
    const centerX = 10 + 40 * PITCH
    const centerY = 20 + 80 * PITCH - 40 * PITCH
    const expectedRadius = radiusPx * PITCH

    for (let i = 0; i < contour.length; i += 2) {
      const radius = Math.hypot(contour[i] - centerX, contour[i + 1] - centerY)
      expect(Math.abs(radius - expectedRadius)).toBeLessThan(0.2)
    }
    expect(signedArea(contour)).toBeLessThan(0)
  })

  it('finds an outer contour and a hole', () => {
    const cols = 60
    const rows = 60
    const data = paper(cols, rows)
    fillCircle(data, cols, rows, 30, 30, 20)
    // Clear a hole by painting paper back in.
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const dx = x + 0.5 - 30
        const dy = y + 0.5 - 30
        if (dx * dx + dy * dy <= 10 * 10) data[y * cols + x] = 1
      }
    }

    const result = traceCutContours(data, cols, rows, rectFor(cols, rows), {
      threshold: 128,
      invert: false,
      simplifyMm: 0.02,
      minLengthMm: 0,
    })

    expect(result.contours).toHaveLength(2)
    for (const contour of result.contours) {
      expect(signedArea(contour)).toBeLessThan(0)
      expect(contour.length).toBeGreaterThanOrEqual(6)
    }
  })

  it('drops tiny contours below the minimum length', () => {
    const cols = 10
    const rows = 10
    const data = paper(cols, rows)
    data[5 * cols + 5] = 0

    const result = traceCutContours(data, cols, rows, rectFor(cols, rows), {
      threshold: 128,
      invert: false,
      simplifyMm: 0,
      minLengthMm: 0.6,
    })
    expect(result.contours).toEqual([])
  })

  it('removes duplicate consecutive points', () => {
    const cols = 20
    const rows = 20
    const data = paper(cols, rows)
    fillCircle(data, cols, rows, 10, 10, 6)

    const result = traceCutContours(data, cols, rows, rectFor(cols, rows), {
      threshold: 128,
      invert: false,
      simplifyMm: 0,
      minLengthMm: 0,
    })

    for (const contour of result.contours) {
      for (let i = 2; i < contour.length; i += 2) {
        const dx = contour[i] - contour[i - 2]
        const dy = contour[i + 1] - contour[i - 1]
        expect(Math.hypot(dx, dy)).toBeGreaterThan(0)
      }
      expect(contourPerimeter(contour)).toBeGreaterThan(0)
    }
  })

  it('reduces point count with a larger RDP tolerance', () => {
    const cols = 80
    const rows = 80
    const data = paper(cols, rows)
    fillCircle(data, cols, rows, 40, 40, 24)

    const fine = traceCutContours(data, cols, rows, rectFor(cols, rows), {
      threshold: 128,
      invert: false,
      simplifyMm: 0,
      minLengthMm: 0,
    })
    const coarse = traceCutContours(data, cols, rows, rectFor(cols, rows), {
      threshold: 128,
      invert: false,
      simplifyMm: 0.5,
      minLengthMm: 0,
    })

    expect(fine.contours[0].length).toBeGreaterThan(coarse.contours[0].length)
    expect(coarse.contours[0].length).toBeGreaterThanOrEqual(6)
  })

  it('caps the number of contours and reports truncation', () => {
    const cols = 40
    const rows = 40
    const data = paper(cols, rows)
    fillRect(data, cols, 2, 2, 8, 8)
    fillRect(data, cols, 20, 20, 30, 30)

    const result = traceCutContours(data, cols, rows, rectFor(cols, rows), {
      threshold: 128,
      invert: false,
      simplifyMm: 0.01,
      minLengthMm: 0,
      maxContours: 1,
    })

    expect(result.contours).toHaveLength(1)
    expect(result.truncated).toBe(true)
  })

  it('returns nothing for an empty mask', () => {
    const data = paper(10, 10)
    const result = traceCutContours(data, 10, 10, rectFor(10, 10), {
      threshold: 128,
      invert: false,
      simplifyMm: 0.08,
    })
    expect(result.contours).toEqual([])
    expect(result.insideCells).toBe(0)
  })
})
