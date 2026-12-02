import { describe, expect, it } from 'vitest'
import { levelsToRgba, rgbaToLuminance } from './preview'

function rgba(...pixels: number[]): Uint8ClampedArray {
  return Uint8ClampedArray.from(pixels)
}

describe('levelsToRgba', () => {
  it('makes zero levels fully transparent', () => {
    const out = new Uint8ClampedArray(4)
    levelsToRgba(Uint8Array.from([0]), 2, out)
    expect(Array.from(out)).toEqual([0, 0, 0, 0])
  })

  it('makes full levels warm and mostly opaque', () => {
    const out = new Uint8ClampedArray(4)
    levelsToRgba(Uint8Array.from([1]), 2, out)
    expect(out[0]).toBe(255)
    expect(out[3]).toBeGreaterThan(240)
  })

  it('scales alpha with grayscale level', () => {
    const out = new Uint8ClampedArray(8)
    levelsToRgba(Uint8Array.from([1, 3]), 5, out)
    expect(out[3]).toBeLessThan(out[7])
  })
})

describe('rgbaToLuminance', () => {
  it('maps black, mid-grey and white correctly', () => {
    const out = new Float32Array(3)
    rgbaToLuminance(rgba(0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255), out)
    expect(out[0]).toBe(0)
    expect(out[1]).toBeCloseTo(128 / 255, 2)
    expect(out[2]).toBe(1)
  })

  it('composites transparent pixels over white', () => {
    const out = new Float32Array(1)
    rgbaToLuminance(rgba(0, 0, 0, 0), out)
    expect(out[0]).toBe(1)
  })

  it('weights green more than blue', () => {
    const out = new Float32Array(2)
    rgbaToLuminance(rgba(0, 255, 0, 255, 0, 0, 255, 255), out)
    expect(out[0]).toBeGreaterThan(out[1])
  })
})
