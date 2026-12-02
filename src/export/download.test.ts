import { describe, expect, it } from 'vitest'
import { gcodeFilename } from './download'

describe('gcodeFilename', () => {
  it('strips the extension and adds the job suffix', () => {
    expect(gcodeFilename('test card.png')).toBe('test-card-laserslicer.gcode')
  })

  it('turns spaces and punctuation into single dashes', () => {
    expect(gcodeFilename('My Photo (final).JPEG')).toBe('my-photo-final-laserslicer.gcode')
  })

  it('keeps letters, numbers, dashes and underscores', () => {
    expect(gcodeFilename('laser_test-01.webp')).toBe('laser_test-01-laserslicer.gcode')
  })

  it('falls back to "job" when the name has no usable characters', () => {
    expect(gcodeFilename('???.png')).toBe('job-laserslicer.gcode')
  })
})
