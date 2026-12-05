import { useMemo, useState } from 'react'
import { useExportGcode } from '@/hooks/useExportGcode'
import { formatBytes } from '@/lib/placement'
import { useSlicerStore } from '@/store/useSlicerStore'
import { useSliceRuntimeStore } from '@/store/useSliceRuntimeStore'

const HEAD_LINES = 16
const TAIL_LINES = 8

export function GcodePanel() {
  const gcode = useSliceRuntimeStore((state) => state.gcode)
  const stats = useSliceRuntimeStore((state) => state.stats)
  const flavor = useSlicerStore((state) => state.settings.machine.flavor)
  const { copyGcode, canExport, filename } = useExportGcode()
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle')

  const preview = useMemo(() => {
    if (!gcode) return { head: [] as string[], tail: [] as string[], total: 0, hidden: 0 }
    const lines = gcode.trimEnd().split('\n')
    const head = lines.slice(0, HEAD_LINES)
    const tail = lines.slice(-TAIL_LINES)
    const hidden = Math.max(0, lines.length - head.length - tail.length)
    return { head, tail, total: lines.length, hidden }
  }, [gcode])

  async function handleCopy() {
    const ok = await copyGcode()
    setCopied(ok ? 'ok' : 'fail')
    window.setTimeout(() => setCopied('idle'), 1800)
  }

  return (
    <section className="border-t border-ink-700 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-ink-400">
          G-code preview
        </p>
        <span className="truncate font-mono text-[9px] uppercase tracking-wider text-ink-500">
          {gcode
            ? `${preview.total.toLocaleString()} lines${
                stats ? ` · ${formatBytes(stats.gcodeBytes)}` : ''
              }`
            : flavor}
        </span>
      </div>

      <pre className="mt-2 h-44 overflow-auto rounded-lg bg-ink-950 p-2.5 font-mono text-[10px] leading-relaxed text-ink-400 ring-1 ring-ink-700">
        {gcode ? (
          <>
            {preview.head.join('\n')}
            {preview.hidden > 0
              ? `\n; … ${preview.hidden.toLocaleString()} lines hidden …\n`
              : '\n'}
            {preview.tail.join('\n')}
          </>
        ) : (
          `; LaserSlicer — Ender 3 laser
; flavor: ${flavor}
; waiting for the slicer…

; The file will start with:
G21        ; millimetres
G90        ; absolute
G94        ; feed per minute
M107       ; laser off
`
        )}
      </pre>

      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={handleCopy}
          disabled={!canExport}
          className="flex-1 rounded-md border border-ink-700 bg-ink-850 px-2 py-1 text-[10px] font-medium text-ink-300 transition hover:border-laser-500/30 hover:text-laser-400 disabled:cursor-not-allowed disabled:text-ink-600"
        >
          {copied === 'ok' ? 'Copied' : copied === 'fail' ? 'Copy failed' : 'Copy all'}
        </button>
        <span className="truncate font-mono text-[9px] text-ink-500">{filename}</span>
      </div>

      <p className="mt-2 text-[10px] leading-relaxed text-ink-500">
        Header, first burns and footer shown. Laser is always off before travel moves.
      </p>
    </section>
  )
}
