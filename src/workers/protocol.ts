import type { DrawnCut } from '@/lib/drawnCut'
import type { ToolpathTimeline } from '@/lib/toolpath'
import type { EngravingSurface, ObjectCut } from '@/source/artwork'
import type { Bounds, Placement, PlacementRect, SliceSettings, SliceStats } from '@/lib/types'

export interface SliceObject {
  id: string
  image: ImageBitmap
  placement: Placement
  engrave: boolean
  surface?: EngravingSurface
  cut: ObjectCut
}

export interface SliceRequest {
  type: 'slice'
  jobId: number
  objects: SliceObject[]
  cutShapes: DrawnCut[]
  sourceName: string
  settings: SliceSettings
}

export interface CancelRequest {
  type: 'cancel'
  jobId: number
}

export type WorkerRequest = SliceRequest | CancelRequest

export interface ArtworkPreview {
  id: string
  rect: PlacementRect
  placement: Placement
  size: { width: number; height: number }
  raster: ImageData | null
  contours: Float32Array[]
}

export interface PreviewMessage {
  type: 'preview'
  jobId: number
  layers: ArtworkPreview[]
  bounds: Bounds | null
  stats: SliceStats
}

export interface GcodeMessage {
  type: 'gcode'
  jobId: number
  gcode: string
  timeline: ToolpathTimeline | null
  stats: SliceStats
}

export interface ErrorMessage {
  type: 'error'
  jobId: number
  message: string
}

export type WorkerResponse = PreviewMessage | GcodeMessage | ErrorMessage
