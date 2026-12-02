import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './defaults'
import { buildGcode, gcodeByteLength, powerToS, type GcodeInput } from './gcode'
import type { RasterSegment } from './raster'
import type { SliceSettings, SliceStats } from './types'

const SEGMENTS: RasterSegment[] = [
  { y: 10, xStart: 5, xEnd: 8, level: 1, powerPct: 60, reverse: false },
  { y: 11, xStart: 5, xEnd: 8, level: 1, powerPct: 60, reverse: true },
]

function stats(): SliceStats {
  return {
    rasterCells: 16,
    burnCells: 6,
    rasterSegments: SEGMENTS.length,
    cutContours: 0,
    cutPoints: 0,
    burnLengthMm: 6,
    travelLengthMm: 20,
    estimatedSeconds: 12,
    gcodeBytes: 0,
    warnings: [],
  }
}

function settings(mutate: (value: SliceSettings) => void = () => {}): SliceSettings {
  const value = structuredClone(DEFAULT_SETTINGS)
  mutate(value)
  return value
}

function input(patch: {
  settings?: SliceSettings
  segments?: RasterSegment[]
} = {}): GcodeInput {
  const segments = patch.segments ?? SEGMENTS
  return {
    settings: patch.settings ?? settings(),
    source: { name: 'test card.png', width: 640, height: 480 },
    segments,
    stats: { ...stats(), rasterSegments: segments.length },
  }
}

function lines(gcode: string): string[] {
  return gcode.split('\n')
}

describe('powerToS', () => {
  it('maps percentages onto S-max', () => {
    const machine = settings().machine
    expect(powerToS(100, machine)).toBe(255)
    expect(powerToS(60, machine)).toBe(153)
    expect(powerToS(0, machine)).toBe(0)
  })

  it('applies the global power scale', () => {
    const machine = { ...settings().machine, powerScale: 50 }
    expect(powerToS(100, machine)).toBe(128)
  })

  it('clamps to S-max and never returns a fraction', () => {
    const machine = { ...settings().machine, sMax: 1000, powerScale: 250 }
    const value = powerToS(100, machine)
    expect(value).toBe(1000)
    expect(Number.isInteger(value)).toBe(true)
  })
})

describe('buildGcode', () => {
  it('emits the fan flavor with M106/M107 and the configured S value', () => {
    const gcode = buildGcode(input())
    expect(gcode).toContain('M107')
    expect(gcode).toContain('M106 S153')
    expect(gcode).not.toContain('M3 ')
  })

  it('emits the Marlin laser flavor with M3/M5', () => {
    const gcode = buildGcode(
      input({ settings: settings((value) => { value.machine.flavor = 'laser' }) }),
    )
    expect(gcode).toContain('M3 S153')
    expect(gcode).toContain('M5')
    expect(gcode).not.toContain('M106')
  })

  it('emits the GRBL flavor with its own S-max', () => {
    const gcode = buildGcode(
      input({ settings: settings((value) => { value.machine.flavor = 'grbl'; value.machine.sMax = 1000 }) }),
    )
    expect(gcode).toContain('M3 S600')
  })

  it('writes a header and a footer', () => {
    const gcode = buildGcode(input())
    const output = lines(gcode)
    expect(output[0]).toMatch(/^; LaserSlicer/)
    expect(output).toContain('G21')
    expect(output).toContain('G90')
    expect(output).toContain('G94')
    expect(gcode.trimEnd().endsWith('; end - 2 segments')).toBe(true)
    expect(gcode.endsWith('\n')).toBe(true)
  })

  it('never travels with the laser on', () => {
    const gcode = buildGcode(input())
    let laserOn = false
    for (const line of lines(gcode)) {
      if (line.startsWith('G0')) {
        expect(laserOn).toBe(false)
      }
      if (line.startsWith('M106 S') || /^M[34] S/.test(line)) laserOn = true
      if (line === 'M107' || line === 'M5') laserOn = false
    }
  })

  it('turns the laser off before changing power', () => {
    const segments: RasterSegment[] = [
      { y: 10, xStart: 0, xEnd: 2, level: 1, powerPct: 30, reverse: false },
      { y: 10, xStart: 2, xEnd: 4, level: 2, powerPct: 70, reverse: false },
    ]
    const output = lines(buildGcode(input({ segments })))
    const firstOn = output.findIndex((line) => line.startsWith('M106 S'))
    const secondOn = output.findIndex((line, index) => index > firstOn && line.startsWith('M106 S'))
    expect(output[secondOn - 1]).toBe('M107')
  })

  it('does not touch Z unless moveToFocusZ is enabled', () => {
    expect(buildGcode(input())).not.toMatch(/^G1 Z/m)
    expect(buildGcode(input())).not.toContain('G28 Z')

    const withZ = buildGcode(
      input({
        settings: settings((value) => {
          value.machine.moveToFocusZ = true
          value.machine.focusZMm = 12.5
        }),
      }),
    )
    expect(withZ).toContain('G1 Z12.500 F600')
  })

  it('refuses to emit a zero focus Z even when the toggle is on', () => {
    const gcode = buildGcode(
      input({
        settings: settings((value) => {
          value.machine.moveToFocusZ = true
          value.machine.focusZMm = 0
        }),
      }),
    )
    expect(gcode).not.toMatch(/^G1 Z/m)
  })

  it('still homes Z when explicitly enabled', () => {
    const gcode = buildGcode(
      input({ settings: settings((value) => { value.machine.homeZ = true }) }),
    )
    expect(gcode).toContain('G28 Z')
  })

  it('skips homing when disabled', () => {
    const gcode = buildGcode(
      input({ settings: settings((value) => { value.machine.homeXY = false }) }),
    )
    expect(gcode).not.toContain('G28 X Y')
  })

  it('emits a header-only file when there are no segments', () => {
    const gcode = buildGcode(input({ segments: [] }))
    expect(gcode).toContain('G21')
    expect(gcode.trimEnd().endsWith('; end - 0 segments')).toBe(true)
    expect(gcode).not.toMatch(/^M10[67] S/m)
  })

  it('produces finite coordinates and no NaN', () => {
    const gcode = buildGcode(input())
    expect(gcode).not.toMatch(/NaN|Infinity/)
  })

  it('refuses non-finite toolpath coordinates', () => {
    const broken: RasterSegment = { ...SEGMENTS[0], xStart: Number.NaN }
    expect(() => buildGcode(input({ segments: [broken] }))).toThrow(
      /non-finite coordinates/,
    )
  })

  it('reports a UTF-8 byte length', () => {
    const gcode = buildGcode(input())
    expect(gcodeByteLength(gcode)).toBe(gcode.length)
  })
})
