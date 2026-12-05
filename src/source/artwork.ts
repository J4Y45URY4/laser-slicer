import type { Placement, RasterSettings, SourceImage } from '@/lib/types'
import type { TextSource } from './renderText'

export type ObjectCut = 'none' | 'outline' | 'frame' | 'sticker'

export interface EngravingSurface extends Pick<RasterSettings, 'powerPct' | 'feedMmMin' | 'mode'> {
  id: string
  name: string
  enabled: boolean
}

interface ObjectOptions {
  surfaceId?: string | null
  id: string
  placement: Placement
  engrave: boolean
  cut: ObjectCut
}

export type Artwork = ObjectOptions &
  ({ kind: 'image'; image: SourceImage } | { kind: 'text'; text: TextSource })

export function artworkName(art: Artwork): string {
  return art.kind === 'image'
    ? art.image.name
    : art.text.content.trim().split(/\r?\n/)[0] || 'Empty text'
}
