import { describe, expect, it } from 'vitest'
import { flattenCut, shapePoints } from './drawnCut'
import { stickerGrid, stickerMask } from './sticker'
import { traceBinaryCutMask } from './trace'

describe('canvas cut shapes', () => {
  it('uses bed coordinates for triangles, rectangles and ellipses drawn in either direction', () => {
    const start = { x: 30, y: 40 }
    const end = { x: 10, y: 20 }
    expect([...flattenCut(shapePoints('rectangle', start, end))]).toEqual([
      10, 20, 10, 40, 30, 40, 30, 20,
    ])
    expect(shapePoints('triangle', start, end)).toContainEqual({ x: 20, y: 40 })
    const ellipse = shapePoints('ellipse', start, end)
    expect(ellipse[0]).toEqual({ x: 30, y: 30 })
    expect(ellipse.length).toBeGreaterThan(16)
    expect(shapePoints('rectangle', start, start)).toEqual([])
  })
})

describe('sticker outlines', () => {
  const rect = { x0: 10, y0: 20, widthMm: 5, heightMm: 5 }

  it('fills holes while preserving distinct exterior outlines', () => {
    const ring = Uint8Array.from([
      1, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0,
    ])
    const grid = stickerGrid(rect, 5, 5, 0)
    const mask = stickerMask(ring, 5, 5, grid, 0)
    expect(mask[(grid.padY + 1) * grid.cols + grid.padX + 1]).toBe(1)
    expect(
      traceBinaryCutMask(mask, grid.cols, grid.rows, grid.rect, { simplifyMm: 0 }).contours,
    ).toHaveLength(2)
  })

  it('adds a physical margin outside the footprint and leaves an empty source empty', () => {
    const grid = stickerGrid(rect, 5, 5, 1)
    const src = new Uint8Array(25)
    src[0] = 1
    const mask = stickerMask(src, 5, 5, grid, 1)
    const offset = grid.padY * grid.cols + grid.padX
    expect(mask[offset - 1]).toBe(1)
    expect(mask[offset - grid.cols - 1]).toBe(0)
    expect(stickerMask(new Uint8Array(25), 5, 5, grid, 1).some(Boolean)).toBe(false)
  })
})
