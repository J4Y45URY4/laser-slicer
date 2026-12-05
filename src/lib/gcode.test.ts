import { Motion, sampleToolpath } from './toolpath'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './defaults'
import {
  buildGcode,
  buildSimulatedGcode,
  gcodeByteLength,
  powerToS,
  type GcodeInput,
} from './gcode'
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
    cutLengthMm: 0,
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

function input(
  patch: {
    settings?: SliceSettings
    segments?: RasterSegment[]
  } = {},
): GcodeInput {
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
  it('uses separate burn feeds for engraving surfaces and clamps them to the machine limit', () => {
    const gcode = buildGcode(
      input({
        settings: settings((value) => {
          value.machine.maxFeedMmMin = 2200
        }),
        segments: [
          { ...SEGMENTS[0], feedMmMin: 800, powerPct: 20 },
          { ...SEGMENTS[1], feedMmMin: 3100, powerPct: 45 },
        ],
      }),
    )
    expect(lines(gcode).filter((line) => line.startsWith('G1 X'))).toEqual([
      'G1 X8.000 Y10.000 F800',
      'G1 X5.000 Y11.000 F2200',
    ])
    expect(gcode).toContain('M106 S51')
    expect(gcode).toContain('M106 S115')
  })

  it('rejects a non-finite surface feed override', () => {
    expect(() =>
      buildGcode(
        input({
          segments: [{ ...SEGMENTS[0], feedMmMin: Number.NaN }],
        }),
      ),
    ).toThrow(/raster feed/)
  })

  it('emits the fan flavor with M106/M107 and the configured S value', () => {
    const gcode = buildGcode(input())
    expect(gcode).toContain('M107')
    expect(gcode).toContain('M106 S153')
    expect(gcode).not.toContain('M3 ')
  })

  it('emits the Marlin laser flavor with M3/M5', () => {
    const gcode = buildGcode(
      input({
        settings: settings((value) => {
          value.machine.flavor = 'laser'
        }),
      }),
    )
    expect(gcode).toContain('M3 S153')
    expect(gcode).toContain('M5')
    expect(gcode).not.toContain('M106')
  })

  it('emits the GRBL flavor with its own S-max', () => {
    const gcode = buildGcode(
      input({
        settings: settings((value) => {
          value.machine.flavor = 'grbl'
          value.machine.sMax = 1000
        }),
      }),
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
      input({
        settings: settings((value) => {
          value.machine.homeZ = true
        }),
      }),
    )
    expect(gcode).toContain('G28 Z')
  })

  it('skips homing when disabled', () => {
    const gcode = buildGcode(
      input({
        settings: settings((value) => {
          value.machine.homeXY = false
        }),
      }),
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
    expect(() => buildGcode(input({ segments: [broken] }))).toThrow(/non-finite coordinates/)
  })

  it('reports a UTF-8 byte length', () => {
    const gcode = buildGcode(input())
    expect(gcodeByteLength(gcode)).toBe(gcode.length)
  })
})

const CUT_CONTOUR = Float32Array.from([50, 50, 60, 50, 60, 60, 50, 60])

function cutInput(
  mutate: (value: SliceSettings) => void = () => {},
  withContours = true,
): GcodeInput {
  return {
    settings: settings((value) => {
      value.cut.enabled = true
      value.cut.passes = 2
      value.cut.powerPct = 40
      value.cut.feedMmMin = 600
      mutate(value)
    }),
    source: { name: 'test card.png', width: 640, height: 480 },
    segments: SEGMENTS,
    contours: withContours ? [CUT_CONTOUR] : [],
    stats: {
      ...stats(),
      cutContours: withContours ? 1 : 0,
      cutPoints: withContours ? 4 : 0,
      cutLengthMm: withContours ? 80 : 0,
      burnLengthMm: withContours ? 86 : 6,
    },
  }
}

describe('cut G-code', () => {
  it('emits every pass at the cut power and closes each contour', () => {
    const gcode = buildGcode(cutInput())
    const output = lines(gcode)

    expect(output.filter((line) => line.startsWith('; cut pass '))).toEqual([
      '; cut pass 1/2',
      '; cut pass 2/2',
    ])
    expect(gcode).toContain('M106 S102')
    expect(output.filter((line) => line === 'G1 X50.000 Y50.000 F600')).toHaveLength(2)
    expect(gcode.trimEnd().endsWith('; end - 2 segments + 1 contour x 2 passes')).toBe(true)
  })

  it('writes the cut summary into the header', () => {
    const gcode = buildGcode(cutInput())
    expect(gcode).toContain('; cut: 2 passes @ 40% 600 mm/min | 1 contour / 4 points')
  })

  it('runs the cut block after the raster block', () => {
    const gcode = buildGcode(cutInput())
    expect(gcode.indexOf('; cut pass 1/2')).toBeGreaterThan(gcode.indexOf('G1 X8.000 Y10.000'))
  })

  it('never travels with the laser on', () => {
    const gcode = buildGcode(cutInput())
    let laserOn = false
    for (const line of lines(gcode)) {
      if (line.startsWith('G0')) expect(laserOn).toBe(false)
      if (line.startsWith('M106 S') || /^M[34] S/.test(line)) laserOn = true
      if (line === 'M107' || line === 'M5') laserOn = false
    }
  })

  it('hops Z between contours when a focus height is set', () => {
    const gcode = buildGcode(
      cutInput((value) => {
        value.cut.liftZMm = 2
        value.machine.focusZMm = 10
      }),
    )
    expect(gcode).toContain('G0 Z12.000 F600')
    expect(gcode).toContain('G0 Z10.000 F600')
  })

  it('skips Z hops when focus Z is zero', () => {
    const gcode = buildGcode(
      cutInput((value) => {
        value.cut.liftZMm = 2
      }),
    )
    expect(gcode).not.toMatch(/^G0 Z/m)
  })

  it('does not emit cut moves when cut is disabled', () => {
    const value = cutInput()
    value.settings.cut.enabled = false
    expect(buildGcode(value)).not.toContain('; cut pass')
  })

  it('skips cut moves when power maps to S0', () => {
    const gcode = buildGcode(
      cutInput((value) => {
        value.cut.powerPct = 0
      }),
    )
    expect(gcode).not.toContain('; cut pass')
    expect(gcode).toContain('; cut: skipped (power maps to S0)')
  })

  it('emits no cut block when the mask produced no contours', () => {
    const gcode = buildGcode(cutInput(() => {}, false))
    expect(gcode).not.toContain('; cut pass')
    expect(gcode.trimEnd().endsWith('; end - 2 segments')).toBe(true)
  })
})

describe('generated toolpath playback', () => {
  it('uses emitted travel and burn speeds and includes the configured switching delay', () => {
    const result = buildSimulatedGcode(
      input({
        settings: settings(({ machine }) => {
          machine.travelFeedMmMin = 600
          machine.toggleDelaySeconds = 0.2
        }),
        segments: [
          { y: 4, xStart: 3, xEnd: 9, level: 1, powerPct: 60, reverse: false, feedMmMin: 600 },
        ],
      }),
    )
    const { timeline, seconds } = result
    if (!timeline) throw new Error('Expected a timeline')
    expect(seconds).toBeCloseTo(0.5 + 0.6 + 0.4 + Math.hypot(9, 4) / 10)
    expect(sampleToolpath(timeline, 0.25)).toMatchObject({ kind: Motion.travel, x: 1.5, y: 2 })
    expect(sampleToolpath(timeline, 0.6)).toMatchObject({ kind: Motion.wait, x: 3, y: 4 })
    const burn = sampleToolpath(timeline, 1)
    expect(burn.kind).toBe(Motion.engrave)
    expect(burn.x).toBeCloseTo(6)
    expect(sampleToolpath(timeline, seconds)).toMatchObject({ kind: Motion.travel, x: 0, y: 0 })
  })

  it('records every cut pass and Z move in the same order as the emitted G-code', () => {
    const config = input({
      settings: settings(({ machine, cut }) => {
        machine.moveToFocusZ = true
        machine.focusZMm = 2
        machine.toggleDelaySeconds = 0
        cut.enabled = true
        cut.powerPct = 60
        cut.passes = 2
        cut.liftZMm = 1
      }),
    })
    config.contours = [Float32Array.from([3, 4, 3, 8, 6, 8, 6, 4])]
    const { gcode, timeline } = buildSimulatedGcode(config)
    if (!timeline) throw new Error('Expected a timeline')
    const emitted = lines(gcode).filter((line) => /^G[01] [XZ]/.test(line))
    const positions: number[][] = []
    let x = 0
    let y = 0
    let z = 0
    for (const line of emitted) {
      const [xPart, yPart, zPart] = ['X', 'Y', 'Z'].map((axis) =>
        line
          .split(' ')
          .find((part) => part.startsWith(axis))
          ?.slice(1),
      )
      const next = [Number(xPart ?? x), Number(yPart ?? y), Number(zPart ?? z)]
      if (next[0] !== x || next[1] !== y || next[2] !== z) positions.push(next)
      ;[x, y, z] = next
    }
    const recorded: number[][] = []
    let cuts = 0
    for (let i = 5; i < timeline.data.length; i += 5) {
      const [, x, y, z, kind] = timeline.data.subarray(i, i + 5)
      recorded.push([x, y, z])
      if (kind === Motion.cut) cuts++
    }
    expect(recorded).toEqual(positions)
    expect(cuts).toBe(8)
  })
})

describe('vertical engraving export', () => {
  it('keeps X fixed, burns along Y, and parks with the laser off', () => {
    const csv = buildGcode(
      input({
        segments: [{ xStart: 8, xEnd: 8, y: 11, yEnd: 15, level: 1, powerPct: 60, reverse: true }],
      }),
    )
    expect(csv).toMatch(
      /G0 X8.000 Y15.000 F\d+\nM106 S153\nG1 X8.000 Y11.000 F\d+\nM107\nG0 X0.000 Y0.000/,
    )
  })
})

describe('RepRapFirmware laser export', () => {
  it('uses configured M452, inline power for every burn, and S0 on rapid moves', () => {
    const config = input({
      settings: settings(({ machine, cut }) => {
        machine.flavor = 'rrf'
        machine.rrfLaserPin = '!exp.heater3'
        machine.rrfPwmHz = 1000
        machine.homeXY = false
        machine.homeZ = false
        cut.enabled = true
        cut.passes = 1
      }),
    })
    config.contours = [Float32Array.from([0, 0, 2, 0, 2, 2])]
    const gcode = buildSimulatedGcode(config).gcode
    expect(gcode).toContain('M5\nM452 C"!exp.heater3" R255 F1000 S0\nG90\nG21\nM3 S0\n')
    expect(gcode).not.toMatch(/^(?:G28|G94|M106|M107)\b/m)
    for (const line of lines(gcode).filter((line) => line.startsWith('G0 ')))
      expect(line).toMatch(/ S0$/)
    const burns = lines(gcode).filter((line) => line.startsWith('G1 X'))
    expect(burns).toHaveLength(5)
    for (const burn of burns) expect(burn).toMatch(/ S[1-9]\d*$/)
    expect(gcode.trimEnd().split('\n').at(-2)).toBe('M5')
  })

  it('requires a configured pin and rejects a multiline pin value', () => {
    const config = input({
      settings: settings(({ machine }) => {
        machine.flavor = 'rrf'
      }),
    })
    expect(() => buildGcode(config)).toThrow(/laser pin/)
    config.settings.machine.rrfLaserPin = 'pin"\nM3 S255'
    expect(() => buildGcode(config)).toThrow(/laser pin/)
  })
})
