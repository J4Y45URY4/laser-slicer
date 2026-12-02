import { create } from 'zustand'
import type { Bounds, SliceStats } from '@/lib/types'

export type SliceStatus = 'idle' | 'slicing' | 'ready' | 'error'

interface SliceRuntimeStore {
  status: SliceStatus
  error: string | null
  raster: ImageData | null
  contours: Float32Array[]
  bounds: Bounds | null
  stats: SliceStats | null
  gcode: string | null

  markSlicing: () => void
  setResult: (result: {
    raster: ImageData | null
    contours: Float32Array[]
    bounds: Bounds | null
    stats: SliceStats
  }) => void
  setGcode: (gcode: string, stats: SliceStats) => void
  setError: (message: string) => void
  reset: () => void
}

export const useSliceRuntimeStore = create<SliceRuntimeStore>()((set) => ({
  status: 'idle',
  error: null,
  raster: null,
  contours: [],
  bounds: null,
  stats: null,
  gcode: null,

  // A new slice invalidates the previous file immediately, so the export
  // button cannot hand out stale G-code while the preview catches up.
  markSlicing: () => set({ status: 'slicing', error: null, gcode: null }),

  setResult: ({ raster, contours, bounds, stats }) =>
    set({ status: 'ready', error: null, raster, contours, bounds, stats }),

  setGcode: (gcode, stats) => set({ gcode, stats }),

  setError: (message) =>
    set({ status: 'error', error: message, raster: null, stats: null, gcode: null }),

  reset: () =>
    set({
      status: 'idle',
      error: null,
      raster: null,
      contours: [],
      bounds: null,
      stats: null,
      gcode: null,
    }),
}))
