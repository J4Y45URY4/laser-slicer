/** G-code dialect. `fan` works on a stock Ender 3 with the laser on the fan port. */
export type Flavor = 'fan' | 'laser' | 'grbl' | 'rrf'

/** Raster conversion strategy. */
export type RasterMode = 'floyd' | 'atkinson' | 'ordered' | 'threshold' | 'grayscale'

export type Anchor = 'front-left' | 'center'

export type RotationDeg = number

export type LaserTrigger = 'M3' | 'M4'

export interface BedSettings {
  widthMm: number
  heightMm: number
}

export interface Placement {
  anchor: Anchor
  /** Rendered width of the image on the bed, in millimetres. */
  widthMm: number
  offsetXMm: number
  offsetYMm: number
  rotationDeg: RotationDeg
}

export interface RasterSettings {
  enabled: boolean
  mode: RasterMode
  /** Y advance per scan line, in millimetres. */
  lineSpacingMm: number
  /** X distance between sampled dots, in millimetres. */
  dotPitchMm: number
  powerPct: number
  feedMmMin: number
  brightness: number
  contrast: number
  gamma: number
  invert: boolean
  serpentine: boolean
  scanAxis?: 'auto' | 'x' | 'y'
  minPowerPct: number
  /** Only used by the `grayscale` mode. */
  quantizeLevels: number
}

export interface CutSettings {
  enabled: boolean
  /** Luminance (0-255) below which a pixel belongs to a cut path. */
  threshold: number
  invert: boolean
  passes: number
  powerPct: number
  feedMmMin: number
  /** RDP simplification tolerance, in millimetres. */
  simplifyMm: number
  stickerMarginMm?: number
  /** Z hop between contours, 0 disables hopping. */
  liftZMm: number
}

export interface MachineSettings {
  flavor: Flavor
  /** Maximum S value the controller accepts (255 for fan/laser, 1000 for GRBL). */
  sMax: number
  /** Global power trim, 0-100. */
  powerScale: number
  travelFeedMmMin: number
  maxFeedMmMin: number
  /** Estimated seconds per laser on/off transition. */
  toggleDelaySeconds?: number
  homeXY: boolean
  /** Off by default: a carriage-mounted laser can crash into the bed on Z homing. */
  homeZ: boolean
  /** Opt-in: emit a single Z move to `focusZMm` before burning. Off by default. */
  moveToFocusZ: boolean
  focusZMm: number
  laserMode: LaserTrigger
  rrfLaserPin?: string
  rrfPwmHz?: number
}

export interface SliceSettings {
  bed: BedSettings
  placement: Placement
  raster: RasterSettings
  cut: CutSettings
  machine: MachineSettings
}

export interface SourceImage {
  name: string
  width: number
  height: number
  /** Object URL for the in-memory file. Never uploaded. */
  url: string
  bytes: number
  type: string
}

export interface PlacementRect {
  x0: number
  y0: number
  widthMm: number
  heightMm: number
}

export interface Overflow {
  left: number
  right: number
  bottom: number
  top: number
  total: number
}

export interface SliceStats {
  rasterCells: number
  burnCells: number
  rasterSegments: number
  cutContours: number
  cutPoints: number
  /** Total cut perimeter across all passes, in millimetres. */
  cutLengthMm: number
  burnLengthMm: number
  travelLengthMm: number
  estimatedSeconds: number
  gcodeBytes: number
  warnings: string[]
}

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}
