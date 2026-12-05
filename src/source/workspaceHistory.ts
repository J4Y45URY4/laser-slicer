import type { DrawnCut } from '@/lib/drawnCut'
import type { SliceSettings } from '@/lib/types'
import type { Artwork, EngravingSurface } from './artwork'

export interface JobPreset extends Pick<SliceSettings, 'raster' | 'cut'> {
  id: string
  name: string
}

export type SurfacePreset = Omit<EngravingSurface, 'enabled'>

export interface WorkspaceSnapshot {
  settings: SliceSettings
  artwork: Artwork[]
  cutShapes: DrawnCut[]
  surfaces: EngravingSurface[]
  selectedId: string | null
  jobPresets: JobPreset[]
  surfacePresets: SurfacePreset[]
}

export interface HistoryEntry {
  snapshot: WorkspaceSnapshot
  label: string
  group?: string
  time: number
}

export function collectArtworkUrls(
  workspace: WorkspaceSnapshot & {
    undoStack: HistoryEntry[]
    redoStack: HistoryEntry[]
  },
): Set<string> {
  const urls = new Set<string>()
  for (const state of [
    workspace,
    ...workspace.undoStack.map(({ snapshot }) => snapshot),
    ...workspace.redoStack.map(({ snapshot }) => snapshot),
  ]) {
    for (const art of state.artwork) if (art.kind === 'image') urls.add(art.image.url)
  }
  return urls
}
