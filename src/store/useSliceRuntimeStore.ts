import type { ToolpathTimeline } from '@/lib/toolpath'
import type { ArtworkPreview } from '@/workers/protocol'
import { create } from 'zustand'
import type { Bounds, SliceStats } from '@/lib/types'

export type SliceStatus = 'idle' | 'slicing' | 'ready' | 'error'

interface SliceRuntimeStore {
  status: SliceStatus
  error: string | null
  layers: ArtworkPreview[]
  bounds: Bounds | null
  stats: SliceStats | null
  gcode: string | null
  timeline: ToolpathTimeline | null

  markSlicing: () => void
  setResult: (result: {
    layers: ArtworkPreview[]
    bounds: Bounds | null
    stats: SliceStats
  }) => void
  setGcode: (gcode: string, stats: SliceStats, timeline: ToolpathTimeline | null) => void
  setError: (message: string) => void
  reset: () => void
}

export const useSliceRuntimeStore = create<SliceRuntimeStore>()((set) => ({
  status: 'idle',
  error: null,
  layers: [],
  bounds: null,
  stats: null,
  gcode: null,
  timeline: null,

  // A new slice invalidates the previous file immediately, so the export
  // button cannot hand out stale G-code while the preview catches up.
  markSlicing: () => set({ status: 'slicing', error: null, gcode: null, timeline: null }),

  setResult: ({ layers, bounds, stats }) =>
    set({ status: 'ready', error: null, layers, bounds, stats }),

  setGcode: (gcode, stats, timeline) => set({ gcode, stats, timeline }),

  setError: (message) =>
    set({
      status: 'error',
      error: message,
      layers: [],
      bounds: null,
      stats: null,
      gcode: null,
      timeline: null,
    }),

  reset: () =>
    set({
      status: 'idle',
      error: null,
      layers: [],
      bounds: null,
      stats: null,
      gcode: null,
      timeline: null,
    }),
}))
