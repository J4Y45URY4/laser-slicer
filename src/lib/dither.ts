import type { RasterMode } from './types'

export interface DitherOptions {
  mode: RasterMode
  serpentine: boolean
  /** Number of output levels for the `grayscale` mode (2..256). */
  levels: number
  invert: boolean
}

export interface DitherResult {
  /** One level per cell. 0 = no burn, `levels - 1` = full power. */
  data: Uint8Array
  levels: number
}

interface DiffusionTap {
  dx: number
  dy: number
  weight: number
}

const FLOYD_STEINBERG: ReadonlyArray<DiffusionTap> = [
  { dx: 1, dy: 0, weight: 7 / 16 },
  { dx: -1, dy: 1, weight: 3 / 16 },
  { dx: 0, dy: 1, weight: 5 / 16 },
  { dx: 1, dy: 1, weight: 1 / 16 },
]

const ATKINSON: ReadonlyArray<DiffusionTap> = [
  { dx: 1, dy: 0, weight: 1 / 8 },
  { dx: 2, dy: 0, weight: 1 / 8 },
  { dx: -1, dy: 1, weight: 1 / 8 },
  { dx: 0, dy: 1, weight: 1 / 8 },
  { dx: 1, dy: 1, weight: 1 / 8 },
  { dx: 0, dy: 2, weight: 1 / 8 },
]

const BAYER_8 = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60,
  28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47,
  7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
]

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

/**
 * Convert luminance to "ink" (1 = burn). Dark pixels burn, so ink is the inverse
 * of luminance unless the user asked to invert the image.
 */
function toInk(luminance: Float32Array, invert: boolean): Float32Array {
  const ink = new Float32Array(luminance.length)
  for (let i = 0; i < luminance.length; i++) {
    const value = clamp01(luminance[i])
    ink[i] = invert ? value : 1 - value
  }
  return ink
}

function threshold(ink: Float32Array): Uint8Array {
  const out = new Uint8Array(ink.length)
  for (let i = 0; i < ink.length; i++) out[i] = ink[i] >= 0.5 ? 1 : 0
  return out
}

function ordered(ink: Float32Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(ink.length)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x
      const thresholdValue = (BAYER_8[(y % 8) * 8 + (x % 8)] + 0.5) / 64
      out[index] = ink[index] > thresholdValue ? 1 : 0
    }
  }
  return out
}

function diffuse(
  ink: Float32Array,
  width: number,
  height: number,
  serpentine: boolean,
  taps: ReadonlyArray<DiffusionTap>,
): Uint8Array {
  const buffer = Float32Array.from(ink)
  const out = new Uint8Array(ink.length)

  for (let y = 0; y < height; y++) {
    const direction = serpentine && (y & 1) === 1 ? -1 : 1
    for (let step = 0; step < width; step++) {
      const x = direction === 1 ? step : width - 1 - step
      const index = y * width + x
      const value = buffer[index]
      const level = value >= 0.5 ? 1 : 0
      out[index] = level
      const error = value - level

      for (const tap of taps) {
        const nx = x + tap.dx * direction
        const ny = y + tap.dy
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue
        buffer[ny * width + nx] += error * tap.weight
      }
    }
  }

  return out
}

function quantize(ink: Float32Array, requestedLevels: number): { data: Uint8Array; levels: number } {
  const levels = Math.max(2, Math.min(256, Math.round(requestedLevels)))
  const maxLevel = levels - 1
  const data = new Uint8Array(ink.length)
  for (let i = 0; i < ink.length; i++) {
    data[i] = Math.round(clamp01(ink[i]) * maxLevel)
  }
  return { data, levels }
}

export function ditherLuminance(
  luminance: Float32Array,
  width: number,
  height: number,
  options: DitherOptions,
): DitherResult {
  const ink = toInk(luminance, options.invert)

  switch (options.mode) {
    case 'threshold':
      return { data: threshold(ink), levels: 2 }
    case 'ordered':
      return { data: ordered(ink, width, height), levels: 2 }
    case 'floyd':
      return { data: diffuse(ink, width, height, options.serpentine, FLOYD_STEINBERG), levels: 2 }
    case 'atkinson':
      return { data: diffuse(ink, width, height, options.serpentine, ATKINSON), levels: 2 }
    case 'grayscale':
      return quantize(ink, options.levels)
    default:
      return { data: threshold(ink), levels: 2 }
  }
}
