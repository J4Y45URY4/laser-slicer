import { formatDuration } from './placement'
import type { Flavor, MachineSettings, SliceSettings, SliceStats } from './types'
import type { RasterSegment } from './raster'

const FLAVOR_LABEL: Record<Flavor, string> = {
  fan: 'fan PWM (M106/M107)',
  laser: 'Marlin laser (M3/M5)',
  grbl: 'GRBL (M3/M5)',
}

function mm(value: number): string {
  return value.toFixed(3)
}

function feed(value: number): number {
  return Math.max(1, Math.round(value))
}

/** Map a 0..100 power percentage to a controller S value, clamped to S-max. */
export function powerToS(powerPct: number, machine: MachineSettings): number {
  const fraction = (powerPct / 100) * (machine.powerScale / 100)
  const value = Math.round(fraction * machine.sMax)
  return Math.max(0, Math.min(machine.sMax, value))
}

function offCommand(flavor: Flavor): string {
  return flavor === 'fan' ? 'M107' : 'M5'
}

function onCommand(flavor: Flavor, laserMode: MachineSettings['laserMode'], s: number): string {
  return flavor === 'fan' ? `M106 S${s}` : `${laserMode} S${s}`
}

export interface GcodeInput {
  settings: SliceSettings
  source: { name: string; width: number; height: number }
  segments: RasterSegment[]
  stats: SliceStats
}

function header(input: GcodeInput): string[] {
  const { settings, source, stats } = input
  const { bed, raster, machine } = settings
  const safeName = source.name.replace(/[\r\n;]+/g, ' ').slice(0, 120)

  return [
    '; LaserSlicer v0.2 - Ender 3 laser',
    `; source: ${safeName} (${source.width}x${source.height} px)`,
    `; bed: ${bed.widthMm.toFixed(1)} x ${bed.heightMm.toFixed(1)} mm`,
    `; flavor: ${FLAVOR_LABEL[machine.flavor]}`,
    `; raster: ${raster.mode} | pitch ${raster.dotPitchMm} mm | spacing ${raster.lineSpacingMm} mm | ${feed(raster.feedMmMin)} mm/min | ${raster.powerPct}%`,
    `; cut: ${settings.cut.enabled ? `${settings.cut.passes} passes requested (raster only in v0.2)` : 'off'}`,
    `; segments: ${stats.rasterSegments} | burn ${stats.burnLengthMm.toFixed(1)} mm | travel ${stats.travelLengthMm.toFixed(1)} mm`,
    `; estimated: ${formatDuration(stats.estimatedSeconds)}`,
    '; verify this file on scrap before running it on hardware',
  ]
}

/**
 * Serialize a raster toolpath to flavor-specific G-code.
 *
 * Invariants enforced here:
 * - the laser is always commanded off before any G0 travel,
 * - power is integer and clamped to S-max,
 * - Z is only touched when the user explicitly opted in,
 * - the file ends with the laser off and a park move.
 */
export function buildGcode(input: GcodeInput): string {
  const { settings, segments, stats } = input
  const { machine } = settings

  for (const segment of segments) {
    if (
      !Number.isFinite(segment.xStart) ||
      !Number.isFinite(segment.xEnd) ||
      !Number.isFinite(segment.y) ||
      !Number.isFinite(segment.powerPct)
    ) {
      throw new Error('Refusing to serialize a toolpath with non-finite coordinates.')
    }
  }

  const off = offCommand(machine.flavor)
  const travelFeed = feed(Math.min(machine.travelFeedMmMin, machine.maxFeedMmMin))
  const burnFeed = feed(Math.min(settings.raster.feedMmMin, machine.maxFeedMmMin))
  const lines: string[] = [...header(input)]

  lines.push('G21', 'G90', 'G94', off)

  if (machine.homeXY) lines.push('G28 X Y')
  if (machine.homeZ) lines.push('G28 Z')
  // A zero focus height is not a valid focus move; emitting G1 Z0 could drive
  // the head into the bed. Treat it as "no Z move" until the user sets a height.
  if (machine.moveToFocusZ && machine.focusZMm > 0) {
    lines.push(`G1 Z${mm(machine.focusZMm)} F${feed(600)}`)
  }

  let laserOn = false
  let lastS = -1
  let cursorX: number | null = null
  let cursorY: number | null = null

  for (const segment of segments) {
    const s = powerToS(segment.powerPct, machine)
    // A zero S value must not produce a travel move either; that would waste
    // time and make the reported travel length disagree with the file.
    if (s <= 0) continue

    const startX = segment.reverse ? segment.xEnd : segment.xStart
    const endX = segment.reverse ? segment.xStart : segment.xEnd

    if (cursorX !== startX || cursorY !== segment.y) {
      if (laserOn) {
        lines.push(off)
        laserOn = false
        lastS = -1
      }
      lines.push(`G0 X${mm(startX)} Y${mm(segment.y)} F${travelFeed}`)
    }

    if (laserOn && s !== lastS) {
      lines.push(off)
      laserOn = false
    }
    if (!laserOn) {
      lines.push(onCommand(machine.flavor, machine.laserMode, s))
      laserOn = true
      lastS = s
    }

    lines.push(`G1 X${mm(endX)} Y${mm(segment.y)} F${burnFeed}`)
    cursorX = endX
    cursorY = segment.y
  }

  if (laserOn) lines.push(off)
  lines.push(`G0 X0.000 Y0.000 F${travelFeed}`)
  lines.push(`; end - ${stats.rasterSegments} segments`)

  return `${lines.join('\n')}\n`
}

/** UTF-8 byte length, used for the size stat and the UI warning. */
export function gcodeByteLength(gcode: string): number {
  return new TextEncoder().encode(gcode).length
}
