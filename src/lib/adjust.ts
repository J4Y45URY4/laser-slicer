export interface ToneOptions {
  /** -100..100 */
  brightness: number
  /** -100..100 */
  contrast: number
  /** 0.2..3 */
  gamma: number
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

/**
 * Apply brightness, contrast and gamma to linear luminance (0 = black, 1 = white).
 * Returns a new buffer; the input is never mutated.
 */
export function tuneLuminance(input: Float32Array, options: ToneOptions): Float32Array {
  const brightness = options.brightness / 100
  const contrast = 1 + options.contrast / 100
  const gamma = Math.max(0.05, options.gamma)
  const inverseGamma = 1 / gamma
  const out = new Float32Array(input.length)

  for (let i = 0; i < input.length; i++) {
    let value = clamp01(input[i])
    if (brightness !== 0) value = clamp01(value + brightness)
    if (contrast !== 1) value = clamp01((value - 0.5) * contrast + 0.5)
    if (gamma !== 1) value = Math.pow(value, inverseGamma)
    out[i] = clamp01(value)
  }

  return out
}
