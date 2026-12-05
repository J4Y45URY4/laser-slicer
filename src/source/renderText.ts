export const TEXT_FONTS = [
  'Arial',
  'Georgia',
  'Courier New',
  'Nanum Pen Script',
  'Anton',
  'Bebas Neue',
  'Caveat',
  'Courgette',
  'Lobster',
  'Pacifico',
] as const

export const DEFAULT_TEXT = {
  content: '',
  font: 'Arial' as (typeof TEXT_FONTS)[number],
  bold: false,
  italic: false,
  style: 'fill' as 'fill' | 'outline',
  stroke: 5,
}

export type TextSource = typeof DEFAULT_TEXT

export async function renderText(source: TextSource): Promise<ImageBitmap> {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Text rendering is unavailable in this browser.')

  const font = [
    source.italic ? 'italic' : '',
    source.bold ? 'bold' : '',
    '160px',
    '"' + source.font + '"',
  ]
    .filter(Boolean)
    .join(' ')
  await document.fonts.load(font, source.content)
  ctx.font = font

  const lines = source.content.trim().split(/\r?\n/)
  const lineHeight = 220
  const metrics = lines.map((line) => ctx.measureText(line))
  const padding = source.style === 'outline' ? source.stroke / 2 + 2 : 2
  const left = Math.min(...metrics.map((metric) => -metric.actualBoundingBoxLeft))
  const right = Math.max(...metrics.map((metric) => metric.actualBoundingBoxRight))
  const top = Math.min(
    ...metrics.map((metric, index) => index * lineHeight - metric.actualBoundingBoxAscent),
  )
  const bottom = Math.max(
    ...metrics.map((metric, index) => index * lineHeight + metric.actualBoundingBoxDescent),
  )
  const width = right - left + padding * 2
  const height = bottom - top + padding * 2
  const scale = Math.min(1, 4096 / Math.max(width, height))
  canvas.width = Math.ceil(width * scale)
  canvas.height = Math.ceil(height * scale)
  ctx.scale(scale, scale)
  ctx.font = font
  ctx.lineJoin = 'round'
  ctx.lineWidth = source.stroke
  lines.forEach((line, index) => {
    const x = padding - left
    const y = padding - top + index * lineHeight
    if (source.style === 'outline') ctx.strokeText(line, x, y)
    else ctx.fillText(line, x, y)
  })
  return createImageBitmap(canvas)
}
