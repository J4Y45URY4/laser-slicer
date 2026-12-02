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

  markSlicing: () => void
  setResult: (result: {
    raster: ImageData | null
    contours: Float32Array[]
    bounds: Bounds | null
    stats: SliceStats
  }) => void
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

  markSlicing: () => set({ status: 'slicing', error: null }),

  setResult: ({ raster, contours, bounds, stats }) =>
    set({ status: 'ready', error: null, raster, contours, bounds, stats }),

  setError: (message) => set({ status: 'error', error: message, raster: null, stats: null }),

  reset: () =>
    set({
      status: 'idle',
      error: null,
      raster: null,
      contours: [],
      bounds: null,
      stats: null,
    }),
}))
