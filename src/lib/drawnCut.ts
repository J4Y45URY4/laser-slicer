export type DrawTool = 'freehand' | 'rectangle' | 'ellipse' | 'triangle'
export interface PointMm {
  x: number
  y: number
}

export interface DrawnCut {
  id: string
  tool: DrawTool
  points: PointMm[]
}

export const CUT_TOOLS: Record<DrawTool, string> = {
  freehand: 'Freehand',
  rectangle: 'Rectangle',
  ellipse: 'Ellipse',
  triangle: 'Triangle',
}

export function shapePoints(tool: DrawTool, start: PointMm, end: PointMm): PointMm[] {
  const left = Math.min(start.x, end.x)
  const bottom = Math.min(start.y, end.y)
  const width = Math.abs(end.x - start.x)
  const height = Math.abs(end.y - start.y)
  if (width < 0.3 || height < 0.3) return []
  if (tool === 'triangle')
    return [
      { x: left, y: bottom },
      { x: left + width / 2, y: bottom + height },
      { x: left + width, y: bottom },
    ]
  if (tool === 'ellipse') {
    const radius = Math.max(width, height) / 2
    // Segment count targets a maximum sagitta of 0.05 mm at the larger radius.
    const count = Math.max(16, Math.ceil(Math.PI / Math.acos(1 - 0.05 / radius)))
    return Array.from({ length: count }, (_, i) => {
      const angle = (-2 * Math.PI * i) / count
      return {
        x: left + ((1 + Math.cos(angle)) * width) / 2,
        y: bottom + ((1 + Math.sin(angle)) * height) / 2,
      }
    })
  }
  return [
    { x: left, y: bottom },
    { x: left, y: bottom + height },
    { x: left + width, y: bottom + height },
    { x: left + width, y: bottom },
  ]
}

export function flattenCut(points: readonly PointMm[]): Float32Array {
  const contour = new Float32Array(points.length * 2)
  points.forEach(({ x, y }, index) => {
    contour[index * 2] = x
    contour[index * 2 + 1] = y
  })
  return contour
}
