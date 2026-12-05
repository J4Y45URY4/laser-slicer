import { useEffect, useState } from 'react'
import { sampleToolpath, Motion, type ToolpathTimeline } from '@/lib/toolpath'
import { bedToScreen, type BedView } from './render'

const SPEEDS = [1, 10, 50, 200, 1000]
const MODES = {
  [Motion.travel]: { label: 'Travel · laser off', color: '#465b80', dashed: true },
  [Motion.engrave]: { label: 'Engraving', color: '#7139c1', dashed: false },
  [Motion.cut]: { label: 'Cutting', color: '#007b70', dashed: false },
  [Motion.wait]: { label: 'Laser switching', color: '#465b80', dashed: true },
  [Motion.vertical]: { label: 'Z move · laser off', color: '#465b80', dashed: true },
}

function timeLabel(seconds: number) {
  const whole = Math.floor(seconds)
  const hours = Math.floor(whole / 3600)
  const minutes = String(Math.floor(whole / 60) % 60).padStart(2, '0')
  const remainder = String(whole % 60).padStart(2, '0')
  return hours ? hours + ':' + minutes + ':' + remainder : minutes + ':' + remainder
}

interface ToolpathPlayerProps {
  timeline: ToolpathTimeline
  view: BedView
  bedHeightMm: number
  onClose: () => void
}

export function ToolpathPlayer({ timeline, view, bedHeightMm, onClose }: ToolpathPlayerProps) {
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(50)
  const complete = position >= timeline.duration - 1e-6
  const isPlaying = playing && !complete

  useEffect(() => {
    if (!isPlaying) return
    let frame = 0
    let previous = performance.now()
    function tick(now: number) {
      const delta = (Math.min(100, now - previous) * speed) / 1000
      previous = now
      setPosition((position) => Math.min(timeline.duration, position + delta))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [isPlaying, speed, timeline])

  const sample = sampleToolpath(timeline, complete ? timeline.duration : position)
  const { label, color, dashed } = MODES[complete ? Motion.travel : sample.kind]
  const [x, y] = bedToScreen(view, bedHeightMm, sample.x, sample.y)
  const [fromX, fromY] = bedToScreen(view, bedHeightMm, sample.fromX, sample.fromY)
  const distance = Math.hypot(x - fromX, y - fromY)
  const angle = Math.atan2(y - fromY, x - fromX)
  const runningLabel = complete ? 'Parked · laser off' : position === 0 ? 'At start' : label

  return (
    <>
      {distance > 0 && !complete && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-10 origin-left border-t-2"
          style={{
            left: fromX,
            top: fromY,
            width: distance,
            borderColor: color,
            borderTopStyle: dashed ? 'dashed' : 'solid',
            transform: 'rotate(' + angle + 'rad)',
          }}
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute z-10 size-4 -translate-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_#382e48]"
        style={{ left: x, top: y, background: color }}
      />
      <section
        aria-label="Toolpath playback"
        className="absolute inset-x-2 bottom-2 z-20 mx-auto max-w-2xl rounded-2xl border border-ink-700 bg-white/95 p-3 shadow-sm sm:inset-x-4 sm:bottom-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
          <span className="font-semibold" style={{ color }}>
            {runningLabel}
          </span>
          <span className="font-mono tabular-nums text-ink-500">
            {timeLabel(position)} / {timeLabel(timeline.duration)}
          </span>
        </div>
        <input
          type="range"
          className="my-1 h-6 w-full"
          aria-label="Toolpath position"
          aria-valuetext={timeLabel(position) + ' of ' + timeLabel(timeline.duration)}
          min={0}
          max={timeline.duration}
          step="any"
          value={position}
          onChange={(event) => {
            setPlaying(false)
            setPosition(Number(event.target.value))
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="min-h-9 rounded-lg bg-laser-500 px-3 text-xs font-semibold text-white"
            onClick={() => {
              if (complete) setPosition(0)
              setPlaying(!isPlaying)
            }}
          >
            {isPlaying ? 'Pause' : complete ? 'Replay' : 'Play'}
          </button>
          <button
            type="button"
            className="min-h-9 rounded-lg bg-pastel-lilac px-2 text-xs text-laser-600"
            onClick={() => {
              setPlaying(false)
              setPosition(0)
            }}
          >
            Restart
          </button>
          <label className="flex items-center gap-1 text-xs text-ink-500">
            <span>Speed</span>
            <select
              value={speed}
              onChange={(event) => setSpeed(Number(event.target.value))}
              className="min-h-9 rounded-lg bg-ink-850 px-1.5 text-xs text-ink-200"
            >
              {SPEEDS.map((speed) => (
                <option key={speed} value={speed}>
                  {speed}×
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="ml-auto min-h-9 rounded-lg bg-ink-850 px-2 text-xs text-ink-300"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </section>
    </>
  )
}
