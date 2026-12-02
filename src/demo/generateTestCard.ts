/**
 * Generates a tonal test card entirely in the browser so the slicer can be
 * tried without hunting for a photo. Not a DOM-free module: it needs a canvas.
 */
export function generateTestCard(): HTMLCanvasElement {
  const width = 960
  const height = 640
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 6
  ctx.strokeRect(18, 18, width - 36, height - 36)

  // Grayscale ramp
  const ramp = ctx.createLinearGradient(60, 0, width - 60, 0)
  ramp.addColorStop(0, '#000000')
  ramp.addColorStop(1, '#ffffff')
  ctx.fillStyle = ramp
  ctx.fillRect(60, 60, width - 120, 64)
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 2
  ctx.strokeRect(60, 60, width - 120, 64)

  ctx.fillStyle = '#000000'
  ctx.font = '600 16px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('TONAL RAMP', 60, 146)
  ctx.textAlign = 'right'
  ctx.fillText('BLACK → WHITE', width - 60, 146)

  // Radial gradient target
  const cx = 250
  const cy = 350
  const radius = 105
  const radial = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius)
  radial.addColorStop(0, '#000000')
  radial.addColorStop(0.55, '#555555')
  radial.addColorStop(1, '#ffffff')
  ctx.fillStyle = radial
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 3
  ctx.stroke()

  // Concentric rings for resolution testing
  const rx = 680
  const ry = 350
  ctx.strokeStyle = '#000000'
  for (let r = 18; r <= 108; r += 18) {
    ctx.lineWidth = r % 36 === 0 ? 4 : 2
    ctx.beginPath()
    ctx.arc(rx, ry, r, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Checkerboard block
  const square = 16
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      if ((row + col) % 2 === 0) {
        ctx.fillStyle = '#000000'
        ctx.fillRect(60 + col * square, 470 + row * square, square, square)
      }
    }
  }
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 2
  ctx.strokeRect(60, 470, square * 4, square * 4)

  // Title
  ctx.fillStyle = '#000000'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.font = '800 96px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('LASER', width / 2, 548)
  ctx.font = '600 22px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('ENDER 3 · TEST CARD', width / 2, 588)

  // Alignment crosshair
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'
  ctx.lineWidth = 1
  ctx.setLineDash([6, 6])
  ctx.beginPath()
  ctx.moveTo(width - 90, 470)
  ctx.lineTo(width - 90, 560)
  ctx.moveTo(width - 135, 515)
  ctx.lineTo(width - 45, 515)
  ctx.stroke()
  ctx.setLineDash([])

  return canvas
}
