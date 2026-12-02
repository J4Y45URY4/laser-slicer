import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, FLAVOR_INFO, MAX_GRID_CELLS, RASTER_MODE_INFO } from './defaults'

describe('defaults', () => {
  it('targets the Ender 3 with fan-port PWM', () => {
    expect(DEFAULT_SETTINGS.bed).toEqual({ widthMm: 220, heightMm: 220 })
    expect(DEFAULT_SETTINGS.machine.flavor).toBe('fan')
    expect(DEFAULT_SETTINGS.machine.sMax).toBe(255)
  })

  it('leaves Z homing disabled for a fixed-focus laser', () => {
    expect(DEFAULT_SETTINGS.machine.homeZ).toBe(false)
  })

  it('enables raster and disables cutting by default', () => {
    expect(DEFAULT_SETTINGS.raster.enabled).toBe(true)
    expect(DEFAULT_SETTINGS.cut.enabled).toBe(false)
  })

  it('offers five raster modes', () => {
    expect(RASTER_MODE_INFO).toHaveLength(5)
    expect(RASTER_MODE_INFO.map((mode) => mode.id)).toContain('floyd')
  })

  it('keeps flavor S-max hints consistent', () => {
    expect(FLAVOR_INFO.fan.sMax).toBe(255)
    expect(FLAVOR_INFO.grbl.sMax).toBe(1000)
  })

  it('uses a sane grid guard', () => {
    expect(MAX_GRID_CELLS).toBeGreaterThan(1_000_000)
  })
})
