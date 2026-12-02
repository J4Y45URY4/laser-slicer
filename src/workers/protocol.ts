import type { Bounds, SliceSettings, SliceStats } from '@/lib/types'

export interface SliceRequest {
  type: 'slice'
  jobId: number
  image: ImageBitmap
  /** Original file name, used in the G-code header and export filename. */
  sourceName: string
  settings: SliceSettings
}

export interface CancelRequest {
  type: 'cancel'
  jobId: number
}

export type WorkerRequest = SliceRequest | CancelRequest

export interface PreviewMessage {
  type: 'preview'
  jobId: number
  /** RGBA preview at grid resolution; null when raster engraving is disabled. */
  raster: ImageData | null
  /** Cut contours in bed-space millimetres, [x0, y0, x1, y1, ...]. */
  contours: Float32Array[]
  bounds: Bounds | null
  stats: SliceStats
}

export interface GcodeMessage {
  type: 'gcode'
  jobId: number
  gcode: string
  stats: SliceStats
}

export interface ErrorMessage {
  type: 'error'
  jobId: number
  message: string
}

export type WorkerResponse = PreviewMessage | GcodeMessage | ErrorMessage
