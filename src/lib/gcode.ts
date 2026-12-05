import { version } from '../../package.json'
import { TOGGLE_SECONDS } from './estimate'
import { createToolpathRecorder, Motion, type MotionKind } from './toolpath'
import { formatDuration } from './placement'
import type { Flavor, MachineSettings, SliceSettings, SliceStats } from './types'
import { rasterEndpoints, type RasterSegment } from './raster'

const FLAVOR_LABEL: Record<Flavor, string> = {
  fan: 'fan PWM (M106/M107)',
  laser: 'Marlin laser (M3/M5)',
  grbl: 'GRBL (M3/M5)',
  rrf: 'RepRapFirmware laser (M452)',
}

export const Z_FEED_MM_MIN = 600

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
  surfaces?: ReadonlyArray<
    Pick<SliceSettings['raster'], 'mode' | 'powerPct' | 'feedMmMin'> & { name: string }
  >
  /** Simplified cut contours in bed-space millimetres. */
  contours?: ReadonlyArray<Float32Array>
  stats: SliceStats
}

function header(input: GcodeInput): string[] {
  const { settings, source, stats } = input
  const { bed, raster, cut, machine } = settings
  const safeName = source.name.replace(/[\r\n;]+/g, ' ').slice(0, 120)

  const cutS = powerToS(cut.powerPct, machine)
  const passes = Math.max(1, Math.round(cut.passes))
  const cutLine = !cut.enabled
    ? 'off'
    : cutS <= 0
      ? 'skipped (power maps to S0)'
      : `${passes} pass${passes === 1 ? '' : 'es'} @ ${cut.powerPct}% ${feed(
          Math.min(cut.feedMmMin, machine.maxFeedMmMin),
        )} mm/min | ${stats.cutContours} contour${stats.cutContours === 1 ? '' : 's'} / ${stats.cutPoints} points`

  return [
    '; LaserSlicer v' + version + ' - Ender 3 laser',
    source.width && source.height
      ? `; source: ${safeName} (${source.width}x${source.height} px)`
      : `; source: ${safeName} (vector artwork)`,
    `; bed: ${bed.widthMm.toFixed(1)} x ${bed.heightMm.toFixed(1)} mm`,
    `; flavor: ${FLAVOR_LABEL[machine.flavor]}`,
    `; raster: ${raster.mode} | pitch ${raster.dotPitchMm} mm | spacing ${raster.lineSpacingMm} mm | ${feed(raster.feedMmMin)} mm/min | ${raster.powerPct}%`,
    ...(input.surfaces ?? []).map(
      ({ name, mode, powerPct, feedMmMin }) =>
        '; surface: ' +
        (name.replace(/[\r\n;]+/g, ' ').trim() || 'Unnamed surface') +
        ' | ' +
        mode +
        ' | ' +
        powerPct +
        '% | ' +
        feed(Math.min(feedMmMin, machine.maxFeedMmMin)) +
        ' mm/min',
    ),
    `; cut: ${cutLine}`,
    `; segments: ${stats.rasterSegments} | contours: ${stats.cutContours} | burn ${stats.burnLengthMm.toFixed(1)} mm | travel ${stats.travelLengthMm.toFixed(1)} mm`,
    `; estimated: ${formatDuration(stats.estimatedSeconds)}`,
    '; verify this file on scrap before running it on hardware',
  ]
}

function assertFinite(value: number, label: string): void {
  if (!Number.isFinite(value)) {
    throw new Error(`Refusing to serialize a toolpath with non-finite coordinates (${label}).`)
  }
}

/**
 * Serialize raster engraving and vector cut paths to flavor-specific G-code.
 *
 * Invariants enforced here:
 * - the laser is always commanded off before any G0 travel,
 * - power is integer and clamped to S-max,
 * - Z is only touched when the user explicitly opted in (focus move or hop),
 * - raster runs first, then cut passes, then a park move.
 */
export function buildGcode(input: GcodeInput): string {
  return serializeGcode(input).gcode
}

export function buildSimulatedGcode(input: GcodeInput) {
  const { machine } = input.settings
  const toggleSeconds = machine.toggleDelaySeconds ?? TOGGLE_SECONDS
  const initialZ =
    machine.homeZ || (machine.moveToFocusZ && machine.focusZMm > 0) ? 0 : machine.focusZMm
  const recorder = createToolpathRecorder(initialZ, toggleSeconds)
  const { gcode, timing } = serializeGcode(input, recorder)
  return { gcode, ...timing }
}

function serializeGcode(input: GcodeInput, recorder?: ReturnType<typeof createToolpathRecorder>) {
  const { settings, segments, stats } = input
  const { machine, cut } = settings
  const contours = input.contours ?? []

  for (const segment of segments) {
    assertFinite(segment.xStart, 'raster X')
    assertFinite(segment.xEnd, 'raster X')
    assertFinite(segment.y, 'raster Y')
    if (segment.yEnd !== undefined) assertFinite(segment.yEnd, 'raster end Y')
    assertFinite(segment.powerPct, 'raster power')
    if (segment.feedMmMin !== undefined) assertFinite(segment.feedMmMin, 'raster feed')
  }
  for (const contour of contours) {
    for (let i = 0; i < contour.length; i++) assertFinite(contour[i], 'cut coordinate')
  }

  const rrf = machine.flavor === 'rrf'
  const off = offCommand(machine.flavor)
  const travelFeed = feed(Math.min(machine.travelFeedMmMin, machine.maxFeedMmMin))
  const burnFeed = feed(Math.min(settings.raster.feedMmMin, machine.maxFeedMmMin))
  const lines: string[] = []

  function moveXY(
    command: 'G0' | 'G1',
    x: number,
    y: number,
    rate: number,
    kind: MotionKind,
    power = 0,
  ) {
    const textX = mm(x)
    const textY = mm(y)
    lines.push(command + ' X' + textX + ' Y' + textY + ' F' + rate + (rrf ? ' S' + power : ''))
    recorder?.xy(Number(textX), Number(textY), rate, kind)
  }

  function moveZ(command: 'G0' | 'G1', z: number) {
    const textZ = mm(z)
    const rate = feed(Z_FEED_MM_MIN)
    lines.push(command + ' Z' + textZ + ' F' + rate + (rrf ? ' S0' : ''))
    recorder?.z(Number(textZ), rate)
  }

  if (rrf) {
    const pin = machine.rrfLaserPin?.trim() ?? ''
    const frequency = Math.round(machine.rrfPwmHz ?? 1000)
    if (!/^!?[a-zA-Z0-9][a-zA-Z0-9._-]{0,39}$/.test(pin)) {
      throw new Error(
        'Enter a valid RepRapFirmware laser pin in Machine settings before exporting.',
      )
    }
    if (!(frequency >= 1 && frequency <= 20000))
      throw new Error('Set the RepRapFirmware PWM frequency to 1-20000 Hz.')
    lines.push(
      'M5',
      'M452 C"' + pin + '" R' + machine.sMax + ' F' + frequency + ' S0',
      'G90',
      'G21',
      'M3 S0',
    )
  } else {
    lines.push('G21', 'G90', 'G94', off)
  }

  if (machine.homeXY) lines.push('G28 X Y')
  if (machine.homeZ) lines.push('G28 Z')
  // A zero focus height is not a valid focus move; emitting G1 Z0 could drive
  // the head into the bed. Treat it as "no Z move" until the user sets a height.
  if (machine.moveToFocusZ && machine.focusZMm > 0) {
    moveZ('G1', machine.focusZMm)
  }

  let laserOn = false
  let lastS = -1
  let cursorX: number | null = null
  let cursorY: number | null = null

  const stop = (): void => {
    if (!laserOn) return
    lines.push(off)
    recorder?.toggle()
    laserOn = false
    lastS = -1
  }

  const travelTo = (x: number, y: number): void => {
    stop()
    if (cursorX === x && cursorY === y) return
    moveXY('G0', x, y, travelFeed, Motion.travel)
    cursorX = x
    cursorY = y
  }

  for (const segment of segments) {
    const s = powerToS(segment.powerPct, machine)
    // A zero S value must not produce a travel move either; that would waste
    // time and make the reported travel length disagree with the file.
    if (s <= 0) continue

    const { startX, startY, endX, endY } = rasterEndpoints(segment)
    travelTo(startX, startY)

    if (laserOn && s !== lastS) stop()
    if (!laserOn) {
      if (!rrf) lines.push(onCommand(machine.flavor, machine.laserMode, s))
      recorder?.toggle()
      laserOn = true
      lastS = s
    }

    const segmentFeed =
      segment.feedMmMin === undefined
        ? burnFeed
        : feed(Math.min(segment.feedMmMin, machine.maxFeedMmMin))
    moveXY('G1', endX, endY, segmentFeed, Motion.engrave, s)
    cursorX = endX
    cursorY = endY
  }

  const cutS = powerToS(cut.powerPct, machine)
  const cutPasses = Math.max(1, Math.round(cut.passes))
  const hopEnabled = cut.liftZMm > 0 && machine.focusZMm > 0
  const hop = hopEnabled ? Math.min(10, cut.liftZMm) : 0
  const cutFeed = feed(Math.min(cut.feedMmMin, machine.maxFeedMmMin))
  let emittedContours = 0

  if (cut.enabled && cutS > 0 && contours.length > 0) {
    for (let pass = 1; pass <= cutPasses; pass++) {
      lines.push(`; cut pass ${pass}/${cutPasses}`)
      for (const contour of contours) {
        const count = Math.floor(contour.length / 2)
        if (count < 3) continue

        const startX = contour[0]
        const startY = contour[1]
        const needsTravel = cursorX !== startX || cursorY !== startY

        if (needsTravel) {
          if (hopEnabled) {
            stop()
            moveZ('G0', machine.focusZMm + hop)
          }
          travelTo(startX, startY)
          if (hopEnabled) {
            moveZ('G0', machine.focusZMm)
          }
        } else {
          stop()
        }

        if (!rrf) lines.push(onCommand(machine.flavor, machine.laserMode, cutS))
        recorder?.toggle()
        laserOn = true
        lastS = cutS

        for (let i = 2; i < contour.length; i += 2) {
          moveXY('G1', contour[i], contour[i + 1], cutFeed, Motion.cut, cutS)
        }
        // Close the loop back to the first point.
        moveXY('G1', startX, startY, cutFeed, Motion.cut, cutS)

        stop()
        cursorX = startX
        cursorY = startY
        if (pass === 1) emittedContours++
      }
    }
  }

  stop()
  travelTo(0, 0)
  if (rrf) lines.push('M5')
  lines.push(
    emittedContours > 0
      ? `; end - ${stats.rasterSegments} segments + ${emittedContours} contour${
          emittedContours === 1 ? '' : 's'
        } x ${cutPasses} passes`
      : `; end - ${stats.rasterSegments} segments`,
  )

  const timing = recorder?.finish() ?? {
    seconds: stats.estimatedSeconds,
    timeline: null,
    truncated: false,
  }
  const statsForHeader = { ...stats, estimatedSeconds: timing.seconds }
  const headerLines = header({ ...input, stats: statsForHeader })
  return { gcode: headerLines.join('\n') + '\n' + lines.join('\n') + '\n', timing }
}

/** UTF-8 byte length, used for the size stat and the UI warning. */
export function gcodeByteLength(gcode: string): number {
  return new TextEncoder().encode(gcode).length
}
