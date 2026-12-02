/**
 * Encode dithered levels as an RGBA burn preview (transparent = no burn).
 * Writes into `out` so the caller can reuse an ImageData buffer.
 */
export function levelsToRgba(values: Uint8Array, levels: number, out: Uint8ClampedArray): void {
  const maxLevel = Math.max(1, levels - 1)

  for (let i = 0; i < values.length; i++) {
    const offset = i * 4
    const level = values[i]

    if (level === 0) {
      out[offset] = 0
      out[offset + 1] = 0
      out[offset + 2] = 0
      out[offset + 3] = 0
      continue
    }

    const t = Math.min(1, level / maxLevel)
    out[offset] = 255
    out[offset + 1] = Math.round(140 + 94 * t)
    out[offset + 2] = Math.round(16 + 112 * t)
    out[offset + 3] = Math.round(80 + 175 * t)
  }
}

/**
 * Convert RGBA pixels to linear luminance (0 = black, 1 = white).
 * Transparent pixels are composited over white, matching paper.
 */
export function rgbaToLuminance(data: Uint8ClampedArray, out: Float32Array): void {
  for (let i = 0, offset = 0; i < out.length; i++, offset += 4) {
    const alpha = data[offset + 3] / 255
    const invAlpha = 1 - alpha
    const r = data[offset] * alpha + 255 * invAlpha
    const g = data[offset + 1] * alpha + 255 * invAlpha
    const b = data[offset + 2] * alpha + 255 * invAlpha
    out[i] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  }
}
