import type { BedSettings, Flavor, RasterMode, SliceSettings } from './types'

export interface BedPreset {
  id: string
  label: string
  widthMm: number
  heightMm: number
}

export const BED_PRESETS: ReadonlyArray<BedPreset> = [
  { id: 'ender3', label: 'Ender 3 / Pro', widthMm: 220, heightMm: 220 },
  { id: 'ender3v2', label: 'Ender 3 V2 / S1', widthMm: 235, heightMm: 235 },
  { id: 'generic300', label: 'Generic 300', widthMm: 300, heightMm: 300 },
]

export const MAX_GRID_CELLS = 16_000_000

export const RASTER_MODE_INFO: ReadonlyArray<{
  id: RasterMode
  label: string
  blurb: string
}> = [
  {
    id: 'floyd',
    label: 'Floyd–Steinberg',
    blurb: 'Classic error diffusion. Best detail for photos.',
  },
  {
    id: 'atkinson',
    label: 'Atkinson',
    blurb: 'Softer, high-contrast look. Great on wood.',
  },
  {
    id: 'ordered',
    label: 'Ordered',
    blurb: 'Bayer 8×8 pattern. Clean, predictable texture.',
  },
  {
    id: 'threshold',
    label: 'Threshold',
    blurb: 'Pure black and white, single power level.',
  },
  {
    id: 'grayscale',
    label: 'Grayscale',
    blurb: 'Modulates power per dot. Smooth, heat-sensitive.',
  },
]

export const FLAVOR_INFO: Record<
  Flavor,
  { label: string; short: string; sMax: number; blurb: string }
> = {
  fan: {
    label: 'Fan PWM · M106/M107',
    short: 'Fan PWM',
    sMax: 255,
    blurb: 'Stock Ender 3: laser control signal wired to the part-cooling fan port.',
  },
  laser: {
    label: 'Marlin laser · M3/M5',
    short: 'Marlin',
    sMax: 255,
    blurb: 'Marlin compiled with LASER_FEATURE / laser spindle support.',
  },
  rrf: {
    label: 'RepRapFirmware laser (M452)',
    short: 'RepRapFirmware',
    sMax: 255,
    blurb:
      'Enter the laser pin from your controller configuration. Use the machine controls to home before starting if automatic homing is disabled.',
  },
  grbl: {
    label: 'GRBL · M3/M5',
    short: 'GRBL',
    sMax: 1000,
    blurb: 'GRBL-compatible controller boards (S usually 0–1000).',
  },
}

export const DEFAULT_BED: BedSettings = { widthMm: 220, heightMm: 220 }

export const DEFAULT_SETTINGS: SliceSettings = {
  bed: { ...DEFAULT_BED },
  placement: {
    anchor: 'center',
    widthMm: 100,
    offsetXMm: 0,
    offsetYMm: 0,
    rotationDeg: 0,
  },
  raster: {
    enabled: true,
    mode: 'floyd',
    lineSpacingMm: 0.15,
    dotPitchMm: 0.15,
    powerPct: 60,
    feedMmMin: 3000,
    brightness: 0,
    contrast: 0,
    gamma: 1,
    invert: false,
    serpentine: true,
    scanAxis: 'auto',
    minPowerPct: 4,
    quantizeLevels: 16,
  },
  cut: {
    enabled: false,
    threshold: 96,
    invert: false,
    passes: 2,
    powerPct: 35,
    feedMmMin: 600,
    simplifyMm: 0.08,
    stickerMarginMm: 1,
    liftZMm: 0,
  },
  machine: {
    flavor: 'fan',
    sMax: 255,
    powerScale: 100,
    travelFeedMmMin: 6000,
    maxFeedMmMin: 6000,
    toggleDelaySeconds: 0.15,
    homeXY: true,
    homeZ: false,
    moveToFocusZ: false,
    focusZMm: 0,
    laserMode: 'M3',
  },
}
