import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './defaults'
import { buildGcode } from './gcode'
import type { RasterSegment } from './raster'
import type { Flavor, SliceSettings, SliceStats } from './types'

const SEGMENTS: RasterSegment[] = [
  { y: 10, xStart: 10, xEnd: 13, level: 1, powerPct: 60, reverse: false },
  { y: 10, xStart: 14, xEnd: 16, level: 1, powerPct: 60, reverse: false },
  { y: 10.15, xStart: 10, xEnd: 16, level: 1, powerPct: 60, reverse: true },
]

const STATS: SliceStats = {
  rasterCells: 24,
  burnCells: 9,
  rasterSegments: 3,
  cutContours: 0,
  cutPoints: 0,
  burnLengthMm: 11,
  travelLengthMm: 29.54,
  estimatedSeconds: 1.4154,
  gcodeBytes: 0,
  warnings: [],
}

function settingsFor(flavor: Flavor): SliceSettings {
  const value = structuredClone(DEFAULT_SETTINGS)
  value.machine.flavor = flavor
  value.machine.sMax = flavor === 'grbl' ? 1000 : 255
  return value
}

function golden(flavor: Flavor): string {
  const path = fileURLToPath(new URL(`./__fixtures__/${flavor}-6x4.gcode`, import.meta.url))
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
}

describe('golden G-code (6x4 fixture)', () => {
  for (const flavor of ['fan', 'laser', 'grbl'] as const) {
    it(`matches the ${flavor} fixture exactly`, () => {
      const gcode = buildGcode({
        settings: settingsFor(flavor),
        source: { name: 'fixture.png', width: 6, height: 4 },
        segments: SEGMENTS,
        stats: STATS,
      })
      expect(gcode).toBe(golden(flavor))
    })
  }
})
