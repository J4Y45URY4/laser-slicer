export const Motion = { travel: 0, engrave: 1, cut: 2, wait: 3, vertical: 4 } as const
export type MotionKind = (typeof Motion)[keyof typeof Motion]

const STRIDE = 5
const MAX_RECORDS = 1_000_000

export interface ToolpathTimeline {
  /** Ordered groups of [end seconds, X, Y, Z, motion kind], starting at the job origin. */
  data: Float64Array
  duration: number
}

export interface ToolpathSample {
  x: number
  y: number
  z: number
  fromX: number
  fromY: number
  kind: MotionKind
}

export function createToolpathRecorder(initialZ: number, toggleSeconds: number) {
  let data: Float64Array | null = new Float64Array(STRIDE * 1024)
  let used = 0
  let seconds = 0
  let x = 0
  let y = 0
  let z = initialZ

  function append(kind: MotionKind) {
    if (!data) return
    if (used >= STRIDE * MAX_RECORDS) {
      data = null
      return
    }
    if (used === data.length) {
      const larger = new Float64Array(Math.min(data.length * 2, STRIDE * MAX_RECORDS))
      larger.set(data)
      data = larger
    }
    data[used++] = seconds
    data[used++] = x
    data[used++] = y
    data[used++] = z
    data[used++] = kind
  }

  append(Motion.travel)

  function move(nextX: number, nextY: number, nextZ: number, feed: number, kind: MotionKind) {
    const distance = Math.hypot(nextX - x, nextY - y, nextZ - z)
    if (distance === 0) return
    seconds += (distance * 60) / feed
    x = nextX
    y = nextY
    z = nextZ
    append(kind)
  }

  return {
    xy: (nextX: number, nextY: number, feed: number, kind: MotionKind) =>
      move(nextX, nextY, z, feed, kind),
    z: (nextZ: number, feed: number) => move(x, y, nextZ, feed, Motion.vertical),
    toggle: () => {
      if (toggleSeconds <= 0) return
      seconds += toggleSeconds
      append(Motion.wait)
    },
    finish: () => ({
      seconds,
      truncated: data === null,
      timeline: data && used > STRIDE ? { data: data.subarray(0, used), duration: seconds } : null,
    }),
  }
}

export function sampleToolpath(timeline: ToolpathTimeline, seconds: number): ToolpathSample {
  const { data, duration } = timeline
  const time = Math.max(0, Math.min(duration, seconds))
  let low = 1
  let high = data.length / STRIDE - 1
  while (low < high) {
    const mid = (low + high) >>> 1
    if (data[mid * STRIDE] < time) low = mid + 1
    else high = mid
  }
  const end = low * STRIDE
  const start = end - STRIDE
  const fraction = (time - data[start]) / (data[end] - data[start])
  const fromX = data[start + 1]
  const fromY = data[start + 2]
  return {
    x: fromX + (data[end + 1] - fromX) * fraction,
    y: fromY + (data[end + 2] - fromY) * fraction,
    z: data[start + 3] + (data[end + 3] - data[start + 3]) * fraction,
    fromX,
    fromY,
    kind: data[end + 4] as MotionKind,
  }
}
