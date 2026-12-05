import { describe, expect, it } from 'vitest'
import { measureCutPath, optimizeCutEntries } from './cut'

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

describe('closed cut entry optimization', () => {
  it('shortens travel for repeated passes and preserves the original contours and order', () => {
    const first = Float32Array.from([9, 9, 5, 9, 5, 5, 9, 5])
    const second = Float32Array.from([26, 12, 18, 12, 18, 8, 26, 8])
    const original = [first, second]
    const previous = measureCutPath(original, 3, 0, 0, true)
    const routed = optimizeCutEntries(original, { passes: 3, startX: 0, startY: 0 })
    const chosen = measureCutPath(routed, 3, 0, 0, true)
    expect(chosen.travelLengthMm).toBeLessThan(previous.travelLengthMm)
    expect(chosen.burnLengthMm).toBeCloseTo(previous.burnLengthMm)
    expect(chosen.toggles).toBe(previous.toggles)
    for (const [index, path] of routed.entries()) {
      const source = [...original[index]]
      const xy = (values: number[]) =>
        Array.from({ length: values.length / 2 }, (_, i) =>
          values.slice(2 * i, 2 * i + 2).join(','),
        )
      const cyclic = xy([...source, ...source]).join('|')
      expect(cyclic).toContain(xy([...path]).join('|'))
    }
  })
})
