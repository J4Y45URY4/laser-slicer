import type { PlacementRect } from '@/lib/types'

export interface BedView {
  scale: number
  originX: number
  originY: number
}

export interface BedSceneOptions {
  bedWidthMm: number
  bedHeightMm: number
  rect: PlacementRect | null
  overflow: boolean
  /** Optional burn preview drawn inside the placement rectangle. */
  raster?: CanvasImageSource | null
  /** Cut contours in bed-space millimetres: [x0, y0, x1, y1, ...]. */
  contours?: ReadonlyArray<Float32Array>
}

const MONO = '"JetBrains Mono", ui-monospace, Consolas, monospace'

export function computeBedView(
  width: number,
  height: number,
  bedWidthMm: number,
  bedHeightMm: number,
): BedView {
  const padding = 44
  const usableW = Math.max(1, width - padding * 2)
  const usableH = Math.max(1, height - padding * 2)
  const scale = Math.min(usableW / bedWidthMm, usableH / bedHeightMm)

  return {
    scale,
    originX: (width - bedWidthMm * scale) / 2,
    originY: (height - bedHeightMm * scale) / 2,
  }
}

export function bedToScreen(
  view: BedView,
  bedHeightMm: number,
  xMm: number,
  yMm: number,
): [number, number] {
  return [view.originX + xMm * view.scale, view.originY + (bedHeightMm - yMm) * view.scale]
}

export function drawBedScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: BedSceneOptions,
): void {
  const { bedWidthMm, bedHeightMm, rect, overflow } = options
  const view = computeBedView(width, height, bedWidthMm, bedHeightMm)
  const { scale, originX, originY } = view
  const bedPxW = bedWidthMm * scale
  const bedPxH = bedHeightMm * scale

  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#0a0a0c'
  ctx.fillRect(0, 0, width, height)

  // Bed surface
  ctx.fillStyle = '#0e0e12'
  ctx.fillRect(originX, originY, bedPxW, bedPxH)

  // Grid: 10 mm minor, 50 mm major
  for (let x = 0; x <= bedWidthMm; x += 10) {
    const [sx] = bedToScreen(view, bedHeightMm, x, 0)
    ctx.strokeStyle = x % 50 === 0 ? 'rgba(255,255,255,0.075)' : 'rgba(255,255,255,0.028)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(sx, originY)
    ctx.lineTo(sx, originY + bedPxH)
    ctx.stroke()
  }
  for (let y = 0; y <= bedHeightMm; y += 10) {
    const [, sy] = bedToScreen(view, bedHeightMm, 0, y)
    ctx.strokeStyle = y % 50 === 0 ? 'rgba(255,255,255,0.075)' : 'rgba(255,255,255,0.028)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(originX, sy)
    ctx.lineTo(originX + bedPxW, sy)
    ctx.stroke()
  }

  // Axis labels
  ctx.font = `10px ${MONO}`
  ctx.fillStyle = '#55555f'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for (let x = 0; x <= bedWidthMm; x += 50) {
    const [sx] = bedToScreen(view, bedHeightMm, x, 0)
    ctx.fillText(String(x), sx, originY + bedPxH + 7)
  }
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  for (let y = 0; y <= bedHeightMm; y += 50) {
    const [, sy] = bedToScreen(view, bedHeightMm, 0, y)
    ctx.fillText(String(y), originX - 7, sy)
  }

  // Bed outline
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'
  ctx.lineWidth = 1.25
  ctx.strokeRect(originX, originY, bedPxW, bedPxH)

  // Corner registration marks
  const mark = 14
  ctx.strokeStyle = 'rgba(255,176,32,0.4)'
  ctx.lineWidth = 1.5
  const right = originX + bedPxW
  const bottom = originY + bedPxH
  const marks: Array<[number, number, number, number, number, number]> = [
    [originX + mark, originY, originX, originY, originX, originY + mark],
    [right - mark, originY, right, originY, right, originY + mark],
    [right, bottom - mark, right, bottom, right - mark, bottom],
    [originX + mark, bottom, originX, bottom, originX, bottom - mark],
  ]
  for (const [x1, y1, x2, y2, x3, y3] of marks) {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.lineTo(x3, y3)
    ctx.stroke()
  }

  // Centre crosshair
  const [cx, cy] = bedToScreen(view, bedHeightMm, bedWidthMm / 2, bedHeightMm / 2)
  ctx.setLineDash([3, 5])
  ctx.strokeStyle = 'rgba(255,255,255,0.09)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(cx - 12, cy)
  ctx.lineTo(cx + 12, cy)
  ctx.moveTo(cx, cy - 12)
  ctx.lineTo(cx, cy + 12)
  ctx.stroke()
  ctx.setLineDash([])

  // Origin marker
  const [ox, oy] = bedToScreen(view, bedHeightMm, 0, 0)
  const originArm = Math.min(26, 9 * scale)
  ctx.strokeStyle = 'rgba(255,176,32,0.8)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(ox, oy)
  ctx.lineTo(ox + originArm, oy)
  ctx.moveTo(ox, oy)
  ctx.lineTo(ox, oy - originArm)
  ctx.stroke()
  ctx.fillStyle = '#ffb020'
  ctx.beginPath()
  ctx.arc(ox, oy, 2.4, 0, Math.PI * 2)
  ctx.fill()

  if (rect) {
    const [left, top] = bedToScreen(view, bedHeightMm, rect.x0, rect.y0 + rect.heightMm)
    const w = rect.widthMm * scale
    const h = rect.heightMm * scale
    const stroke = overflow ? 'rgba(248,113,113,0.9)' : 'rgba(255,176,32,0.8)'

    ctx.fillStyle = overflow ? 'rgba(248,113,113,0.09)' : 'rgba(255,176,32,0.06)'
    ctx.fillRect(left, top, w, h)

    if (options.raster) {
      ctx.save()
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(options.raster, left, top, w, h)
      ctx.restore()
    }

    if (options.contours && options.contours.length > 0) {
      ctx.save()
      ctx.strokeStyle = 'rgba(45,212,191,0.9)'
      ctx.lineWidth = 1.25
      for (const contour of options.contours) {
        ctx.beginPath()
        for (let i = 0; i + 1 < contour.length; i += 2) {
          const [px, py] = bedToScreen(view, bedHeightMm, contour[i], contour[i + 1])
          if (i === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        ctx.closePath()
        ctx.stroke()
      }
      ctx.restore()
    }

    ctx.setLineDash([6, 4])
    ctx.strokeStyle = stroke
    ctx.lineWidth = 1.25
    ctx.strokeRect(left, top, w, h)
    ctx.setLineDash([])

    // Solid corner brackets
    const bracket = Math.min(16, w / 4, h / 4)
    ctx.strokeStyle = overflow ? '#f87171' : '#ffb020'
    ctx.lineWidth = 2
    const brackets: Array<[number, number, number, number, number, number]> = [
      [left, top + bracket, left, top, left + bracket, top],
      [left + w - bracket, top, left + w, top, left + w, top + bracket],
      [left + w, top + h - bracket, left + w, top + h, left + w - bracket, top + h],
      [left + bracket, top + h, left, top + h, left, top + h - bracket],
    ]
    for (const [x1, y1, x2, y2, x3, y3] of brackets) {
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.lineTo(x3, y3)
      ctx.stroke()
    }

    // Dimension label
    ctx.font = `11px ${MONO}`
    ctx.fillStyle = overflow ? '#f87171' : '#ffc95e'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'bottom'
    const labelX = Math.min(Math.max(left, 4), Math.max(4, width - 130))
    const labelY = top > 20 ? top - 7 : top + 15
    ctx.fillText(`${rect.widthMm.toFixed(1)} × ${rect.heightMm.toFixed(1)} mm`, labelX, labelY)
  }

  // Scale bar
  const barPx = 50 * scale
  if (barPx > 24 && width > barPx + 40) {
    const bx = width - 18 - barPx
    const by = height - 16
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(bx, by)
    ctx.lineTo(bx + barPx, by)
    ctx.moveTo(bx, by - 4)
    ctx.lineTo(bx, by + 4)
    ctx.moveTo(bx + barPx, by - 4)
    ctx.lineTo(bx + barPx, by + 4)
    ctx.stroke()
    ctx.fillStyle = '#6a6a76'
    ctx.font = `10px ${MONO}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText('50 mm', bx + barPx / 2, by - 4)
  }
}
