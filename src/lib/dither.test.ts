import { describe, expect, it } from 'vitest'
import { ditherLuminance, type DitherOptions } from './dither'

function options(patch: Partial<DitherOptions> = {}): DitherOptions {
  return { mode: 'floyd', serpentine: true, levels: 16, invert: false, ...patch }
}

function gradient(width: number, height: number): Float32Array {
  const data = new Float32Array(width * height)
  for (let i = 0; i < data.length; i++) data[i] = i / (data.length - 1)
  return data
}

function mean(values: Uint8Array): number {
  let sum = 0
  for (const value of values) sum += value
  return sum / values.length
}

describe('ditherLuminance', () => {
  it('burns dark pixels and leaves white untouched in threshold mode', () => {
    const result = ditherLuminance(Float32Array.from([0, 0.2, 0.8, 1]), 4, 1, options({ mode: 'threshold' }))
    expect(Array.from(result.data)).toEqual([1, 1, 0, 0])
    expect(result.levels).toBe(2)
  })

  it('inverts ink when the invert flag is set', () => {
    const result = ditherLuminance(Float32Array.from([0, 1]), 2, 1, options({ mode: 'threshold', invert: true }))
    expect(Array.from(result.data)).toEqual([0, 1])
  })

  it('produces only 0/1 in ordered mode and roughly half coverage at mid-grey', () => {
    const width = 64
    const height = 64
    const flat = new Float32Array(width * height).fill(0.5)
    const result = ditherLuminance(flat, width, height, options({ mode: 'ordered' }))
    for (const value of result.data) expect(value === 0 || value === 1).toBe(true)
    expect(mean(result.data)).toBeCloseTo(0.5, 1)
  })

  it('conserves average ink with Floyd–Steinberg', () => {
    const flat = new Float32Array(96 * 96).fill(0.5)
    const result = ditherLuminance(flat, 96, 96, options({ mode: 'floyd' }))
    expect(mean(result.data)).toBeCloseTo(0.5, 1)
  })

  it('conserves average ink across a gradient with Floyd–Steinberg', () => {
    const width = 64
    const height = 64
    const input = gradient(width, height)
    const result = ditherLuminance(input, width, height, options({ mode: 'floyd' }))
    const expectedInk = 1 - mean(input as unknown as Uint8Array)
    expect(mean(result.data)).toBeGreaterThan(expectedInk - 0.08)
    expect(mean(result.data)).toBeLessThan(expectedInk + 0.08)
  })

  it('produces a binary result with Atkinson', () => {
    const result = ditherLuminance(gradient(48, 48), 48, 48, options({ mode: 'atkinson' }))
    for (const value of result.data) expect(value === 0 || value === 1).toBe(true)
  })

  it('serpentine and raster scans are deterministic and differ', () => {
    const input = gradient(32, 32)
    const a = ditherLuminance(input, 32, 32, options({ serpentine: true }))
    const b = ditherLuminance(input, 32, 32, options({ serpentine: false }))
    const c = ditherLuminance(input, 32, 32, options({ serpentine: true }))
    expect(Array.from(a.data)).toEqual(Array.from(c.data))
    expect(Array.from(a.data)).not.toEqual(Array.from(b.data))
  })

  it('quantizes grayscale ink into the requested number of levels', () => {
    const input = Float32Array.from([1, 0.75, 0.5, 0.25, 0])
    const result = ditherLuminance(input, 5, 1, options({ mode: 'grayscale', levels: 5 }))
    expect(result.levels).toBe(5)
    expect(Array.from(result.data)).toEqual([0, 1, 2, 3, 4])
  })

  it('clamps grayscale levels to a safe range', () => {
    const result = ditherLuminance(Float32Array.from([0.5]), 1, 1, options({ mode: 'grayscale', levels: 500 }))
    expect(result.levels).toBe(256)
    expect(result.data[0]).toBe(128)
  })
})
