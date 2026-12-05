import type { PlacementRect } from './types'

export function stickerGrid(rect: PlacementRect, cols: number, rows: number, marginMm: number) {
  const pitch = rect.widthMm / cols
  const spacing = rect.heightMm / rows
  const padX = Math.ceil(marginMm / pitch) + 1
  const padY = Math.ceil(marginMm / spacing) + 1
  return {
    cols: cols + 2 * padX,
    rows: rows + 2 * padY,
    padX,
    padY,
    pitch,
    spacing,
    rect: {
      x0: rect.x0 - padX * pitch,
      y0: rect.y0 - padY * spacing,
      widthMm: rect.widthMm + 2 * padX * pitch,
      heightMm: rect.heightMm + 2 * padY * spacing,
    },
  }
}

/** Distance to the closest foreground cell, in millimetres, on a padded grid. */
export function stickerMask(
  source: Uint8Array,
  sourceCols: number,
  sourceRows: number,
  grid: ReturnType<typeof stickerGrid>,
  marginMm: number,
): Uint8Array {
  const { cols, rows, padX, padY, pitch, spacing } = grid
  const horizontal = new Float32Array(cols * rows)
  horizontal.fill(Infinity)
  for (let row = 0; row < sourceRows; row++) {
    const offset = (row + padY) * cols
    const input = row * sourceCols
    let previous = -Infinity
    for (let x = 0; x < cols; x++) {
      if (x >= padX && x < padX + sourceCols && source[input + x - padX]) previous = x
      horizontal[offset + x] = ((x - previous) * pitch) ** 2
    }
    let next = Infinity
    for (let x = cols - 1; x >= 0; x--) {
      if (x >= padX && x < padX + sourceCols && source[input + x - padX]) next = x
      horizontal[offset + x] = Math.min(horizontal[offset + x], ((next - x) * pitch) ** 2)
    }
  }

  // Lower envelope of the squared vertical distances for each column.
  const mask = new Uint8Array(cols * rows)
  const candidates = new Int32Array(rows)
  const breaks = new Float64Array(rows + 1)
  const spacingSquared = spacing * spacing
  const radiusSquared = marginMm * marginMm
  for (let x = 0; x < cols; x++) {
    let count = 0
    for (let row = padY; row < padY + sourceRows; row++) {
      const value = horizontal[row * cols + x]
      if (!Number.isFinite(value)) continue
      let start = -Infinity
      while (count > 0) {
        const prior = candidates[count - 1]
        const priorValue = horizontal[prior * cols + x]
        start = (value - priorValue) / (2 * spacingSquared * (row - prior)) + (row + prior) / 2
        if (start > breaks[count - 1]) break
        count--
      }
      candidates[count] = row
      breaks[count] = count === 0 ? -Infinity : start
      count++
    }
    if (!count) continue
    breaks[count] = Infinity
    let active = 0
    for (let row = 0; row < rows; row++) {
      while (breaks[active + 1] < row) active++
      const closest = candidates[active]
      const distance = horizontal[closest * cols + x] + (row - closest) ** 2 * spacingSquared
      if (distance <= radiusSquared + 1e-6) mask[row * cols + x] = 1
    }
  }

  // Mark the background connected to the padded edge. Other blank areas are holes.
  const queue = new Int32Array(mask.length)
  let read = 0
  let write = 0
  function visit(i: number) {
    if (mask[i] !== 0) return
    mask[i] = 2
    queue[write++] = i
  }
  visit(0)
  while (read < write) {
    const i = queue[read++]
    const col = i % cols
    if (col > 0) visit(i - 1)
    if (col + 1 < cols) visit(i + 1)
    if (i >= cols) visit(i - cols)
    if (i + cols < mask.length) visit(i + cols)
  }
  for (let i = 0; i < mask.length; i++) mask[i] = mask[i] === 2 ? 0 : 1
  return mask
}
