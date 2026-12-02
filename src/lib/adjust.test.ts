import { describe, expect, it } from 'vitest'
import { tuneLuminance } from './adjust'

function fixture(values: number[]): Float32Array {
  return Float32Array.from(values)
}

describe('tuneLuminance', () => {
  it('is an identity transform with neutral settings', () => {
    const input = fixture([0, 0.25, 0.5, 0.75, 1])
    const out = tuneLuminance(input, { brightness: 0, contrast: 0, gamma: 1 })
    expect(Array.from(out)).toEqual(Array.from(input))
  })

  it('raises luminance with positive brightness', () => {
    const out = tuneLuminance(fixture([0.4]), { brightness: 20, contrast: 0, gamma: 1 })
    expect(out[0]).toBeCloseTo(0.6)
  })

  it('darkens with negative brightness and clamps at zero', () => {
    const out = tuneLuminance(fixture([0.1, 0.9]), { brightness: -40, contrast: 0, gamma: 1 })
    expect(out[0]).toBe(0)
    expect(out[1]).toBeCloseTo(0.5)
  })

  it('pushes values away from mid-grey with positive contrast', () => {
    const out = tuneLuminance(fixture([0.25, 0.75]), { brightness: 0, contrast: 50, gamma: 1 })
    expect(out[0]).toBeCloseTo(0.125)
    expect(out[1]).toBeCloseTo(0.875)
  })

  it('flattens towards mid-grey with negative contrast', () => {
    const out = tuneLuminance(fixture([0, 1]), { brightness: 0, contrast: -50, gamma: 1 })
    expect(out[0]).toBeCloseTo(0.25)
    expect(out[1]).toBeCloseTo(0.75)
  })

  it('brightens midtones with gamma above one', () => {
    const out = tuneLuminance(fixture([0.25]), { brightness: 0, contrast: 0, gamma: 2 })
    expect(out[0]).toBeCloseTo(0.5)
  })

  it('does not mutate the input buffer', () => {
    const input = fixture([0.25])
    tuneLuminance(input, { brightness: 50, contrast: 50, gamma: 2 })
    expect(input[0]).toBe(0.25)
  })
})
