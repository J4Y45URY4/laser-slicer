import { describe, expect, it } from 'vitest'
import { estimateJobSeconds, estimateSeconds } from './estimate'

const base = {
  burnLengthMm: 600,
  travelLengthMm: 100,
  burnFeedMmMin: 600,
  travelFeedMmMin: 6000,
  laserToggles: 0,
}

describe('estimateSeconds', () => {
  it('adds burn and travel time', () => {
    // 600 mm at 600 mm/min = 60 s, 100 mm at 6000 mm/min = 1 s.
    expect(estimateSeconds(base)).toBeCloseTo(61)
  })

  it('charges a fixed allowance per laser toggle', () => {
    expect(estimateSeconds({ ...base, laserToggles: 10 })).toBeCloseTo(61 + 10 * 0.15)
  })

  it('guards against zero or negative feeds', () => {
    const result = estimateSeconds({
      burnLengthMm: 60,
      travelLengthMm: 60,
      burnFeedMmMin: 0,
      travelFeedMmMin: -10,
      laserToggles: 0,
    })
    expect(Number.isFinite(result)).toBe(true)
    expect(result).toBeGreaterThan(0)
  })

  it('ignores negative toggle counts', () => {
    expect(estimateSeconds({ ...base, laserToggles: -5 })).toBeCloseTo(61)
  })
})

describe('estimateJobSeconds', () => {
  it('runs each phase at its own burn feed and shares the travel feed', () => {
    const seconds = estimateJobSeconds({
      phases: [
        { burnLengthMm: 600, travelLengthMm: 100, burnFeedMmMin: 600 },
        { burnLengthMm: 120, travelLengthMm: 20, burnFeedMmMin: 300 },
      ],
      travelFeedMmMin: 6000,
      laserToggles: 0,
    })
    // Raster: 60 s + 1 s. Cut: 24 s + 0.2 s.
    expect(seconds).toBeCloseTo(85.2)
  })

  it('charges toggles once for the whole job', () => {
    const seconds = estimateJobSeconds({
      phases: [{ burnLengthMm: 600, travelLengthMm: 100, burnFeedMmMin: 600 }],
      travelFeedMmMin: 6000,
      laserToggles: 10,
    })
    expect(seconds).toBeCloseTo(61 + 10 * 0.15)
  })
})
