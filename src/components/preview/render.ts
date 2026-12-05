import type { PlacementRect } from '@/lib/types'

export interface BedView {
  scale: number
  originX: number
  originY: number
}

interface BedArtwork {
  rect: PlacementRect
  selected: boolean
  overflow: boolean
  raster?: CanvasImageSource | null
  contours?: ReadonlyArray<Float32Array>
  contourSource?: PlacementRect
  rotationPreview?: { angle: number; widthMm: number; heightMm: number }
}

export interface BedSceneOptions {
  bedWidthMm: number
  bedHeightMm: number
  artwork: BedArtwork[]
  drawnContours?: ReadonlyArray<Float32Array>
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
  const { bedWidthMm, bedHeightMm, artwork } = options
  const view = computeBedView(width, height, bedWidthMm, bedHeightMm)
  const { scale, originX, originY } = view
  const bedPxW = bedWidthMm * scale
  const bedPxH = bedHeightMm * scale

  ctx.clearRect(0, 0, width, height)
  const backdrop = ctx.createLinearGradient(0, 0, width, height)
  backdrop.addColorStop(0, '#e9d7ff')
  backdrop.addColorStop(0.55, '#ffe4ee')
  backdrop.addColorStop(1, '#cbf5e8')
  ctx.fillStyle = backdrop
  ctx.fillRect(0, 0, width, height)

  // Bed surface
  ctx.fillStyle = '#fffdf8'
  ctx.fillRect(originX, originY, bedPxW, bedPxH)

  // Grid: 10 mm minor, 50 mm major
  for (let x = 0; x <= bedWidthMm; x += 10) {
    const [sx] = bedToScreen(view, bedHeightMm, x, 0)
    ctx.strokeStyle = x % 50 === 0 ? 'rgba(60,39,85,0.17)' : 'rgba(60,39,85,0.08)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(sx, originY)
    ctx.lineTo(sx, originY + bedPxH)
    ctx.stroke()
  }
  for (let y = 0; y <= bedHeightMm; y += 10) {
    const [, sy] = bedToScreen(view, bedHeightMm, 0, y)
    ctx.strokeStyle = y % 50 === 0 ? 'rgba(60,39,85,0.17)' : 'rgba(60,39,85,0.08)'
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
  ctx.strokeStyle = 'rgba(60,39,85,0.16)'
  ctx.lineWidth = 1.25
  ctx.strokeRect(originX, originY, bedPxW, bedPxH)

  // Corner registration marks
  const mark = 14
  ctx.strokeStyle = 'rgba(133,68,16,0.4)'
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
  ctx.strokeStyle = 'rgba(60,39,85,0.09)'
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
  ctx.strokeStyle = 'rgba(133,68,16,0.8)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(ox, oy)
  ctx.lineTo(ox + originArm, oy)
  ctx.moveTo(ox, oy)
  ctx.lineTo(ox, oy - originArm)
  ctx.stroke()
  ctx.fillStyle = '#884819'
  ctx.beginPath()
  ctx.arc(ox, oy, 2.4, 0, Math.PI * 2)
  ctx.fill()

  for (const item of artwork) {
    const { rect, overflow } = item
    const [left, top] = bedToScreen(view, bedHeightMm, rect.x0, rect.y0 + rect.heightMm)
    const w = rect.widthMm * scale
    const h = rect.heightMm * scale
    const stroke = overflow ? 'rgba(248,113,113,0.9)' : 'rgba(133,68,16,0.8)'

    if (item.selected || overflow) {
      ctx.fillStyle = overflow ? 'rgba(248,113,113,0.09)' : 'rgba(105,59,184,0.05)'
      ctx.fillRect(left, top, w, h)
    }

    ctx.save()
    const rotation = item.rotationPreview
    let content = rect
    if (rotation) {
      const centerX = rect.x0 + rect.widthMm / 2
      const centerY = rect.y0 + rect.heightMm / 2
      const [x, y] = bedToScreen(view, bedHeightMm, centerX, centerY)
      ctx.translate(x, y)
      ctx.rotate((rotation.angle * Math.PI) / 180)
      ctx.translate(-x, -y)
      content = {
        x0: centerX - rotation.widthMm / 2,
        y0: centerY - rotation.heightMm / 2,
        widthMm: rotation.widthMm,
        heightMm: rotation.heightMm,
      }
    }

    if (item.raster) {
      ctx.save()
      ctx.imageSmoothingEnabled = false
      const [x, y] = bedToScreen(view, bedHeightMm, content.x0, content.y0 + content.heightMm)
      ctx.drawImage(item.raster, x, y, content.widthMm * scale, content.heightMm * scale)
      ctx.restore()
    }

    if (item.contours && item.contours.length > 0) {
      ctx.save()
      ctx.strokeStyle = 'rgba(0,115,107,0.9)'
      ctx.lineWidth = 1.25
      const source = item.contourSource ?? content
      const ratioX = content.widthMm / source.widthMm
      const ratioY = content.heightMm / source.heightMm
      for (const contour of item.contours) {
        ctx.beginPath()
        for (let i = 0; i + 1 < contour.length; i += 2) {
          const x = content.x0 + (contour[i] - source.x0) * ratioX
          const y = content.y0 + (contour[i + 1] - source.y0) * ratioY
          const [px, py] = bedToScreen(view, bedHeightMm, x, y)
          if (i === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        ctx.closePath()
        ctx.stroke()
      }
      ctx.restore()
    }

    ctx.restore()

    if (!item.selected && !overflow) continue
    ctx.setLineDash([6, 4])
    ctx.strokeStyle = stroke
    ctx.lineWidth = 1.25
    ctx.strokeRect(left, top, w, h)
    ctx.setLineDash([])

    // Solid corner brackets
    const bracket = Math.min(16, w / 4, h / 4)
    ctx.strokeStyle = overflow ? '#b72c49' : '#884819'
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
    ctx.fillStyle = overflow ? '#b72c49' : '#884819'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'bottom'
    const labelX = Math.min(Math.max(left, 4), Math.max(4, width - 130))
    const labelY = top > 20 ? top - 7 : top + 15
    ctx.fillText(`${rect.widthMm.toFixed(1)} × ${rect.heightMm.toFixed(1)} mm`, labelX, labelY)
  }

  if (options.drawnContours?.length) drawCutContours(ctx, view, bedHeightMm, options.drawnContours)

  // Scale bar
  const barPx = 50 * scale
  if (barPx > 24 && width > barPx + 40) {
    const bx = width - 18 - barPx
    const by = height - 16
    ctx.strokeStyle = 'rgba(60,39,85,0.35)'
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

export function drawCutContours(
  ctx: CanvasRenderingContext2D,
  view: BedView,
  bedHeight: number,
  contours: ReadonlyArray<Float32Array>,
  draft = false,
) {
  ctx.save()
  ctx.strokeStyle = '#00736b'
  ctx.lineWidth = draft ? 2 : 1.6
  if (draft) ctx.setLineDash([5, 4])
  for (const contour of contours) {
    if (contour.length < 4) continue
    ctx.beginPath()
    for (let i = 0; i + 1 < contour.length; i += 2) {
      const [x, y] = bedToScreen(view, bedHeight, contour[i], contour[i + 1])
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.stroke()
  }
  ctx.restore()
}
