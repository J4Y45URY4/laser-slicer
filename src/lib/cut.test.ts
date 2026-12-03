import { describe, expect, it } from 'vitest'
import { measureCutPath } from './cut'

// A 10 x 10 mm square starting at the origin, clockwise.
const SQUARE = Float32Array.from([0, 0, 10, 0, 10, 10, 0, 10])

describe('measureCutPath', () => {
  it('measures perimeter per pass and counts toggles', () => {
    const result = measureCutPath([SQUARE], 2, 0, 0)
    expect(result.burnLengthMm).toBeCloseTo(80, 6)
    expect(result.toggles).toBe(4)
    expect(result.pointCount).toBe(4)
    expect(result.travelLengthMm).toBe(0)
    expect(result.endX).toBe(0)
    expect(result.endY).toBe(0)
  })

  it('charges travel to the first point of each pass', () => {
    const result = measureCutPath([SQUARE], 2, -5, -5)
    // Both passes start at (0, 0); only the first needs travel.
    expect(result.travelLengthMm).toBeCloseTo(Math.hypot(5, 5), 6)
  })

  it('adds the park move when requested', () => {
    const result = measureCutPath([SQUARE], 1, 0, 0, true)
    expect(result.travelLengthMm).toBe(0)
    expect(result.endX).toBe(0)
    expect(result.endY).toBe(0)
  })

  it('ignores degenerate contours', () => {
    const degenerate = Float32Array.from([1, 1, 2, 2])
    const result = measureCutPath([degenerate], 3, 0, 0)
    expect(result.burnLengthMm).toBe(0)
    expect(result.toggles).toBe(0)
    expect(result.pointCount).toBe(0)
    expect(result.endX).toBe(0)
  })

  it('handles an empty contour list', () => {
    const result = measureCutPath([], 2, 4, 5, true)
    expect(result.burnLengthMm).toBe(0)
    expect(result.travelLengthMm).toBeCloseTo(Math.hypot(4, 5), 6)
    expect(result.endX).toBe(0)
    expect(result.endY).toBe(0)
  })
})
