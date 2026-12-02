export interface EstimateInput {
  burnLengthMm: number
  travelLengthMm: number
  burnFeedMmMin: number
  travelFeedMmMin: number
  /** Number of laser on/off transitions (each costs a small response allowance). */
  laserToggles: number
}

export const TOGGLE_SECONDS = 0.15

/** Estimate job duration in seconds from path lengths and feeds. */
export function estimateSeconds(input: EstimateInput): number {
  const burnFeed = Math.max(1, input.burnFeedMmMin)
  const travelFeed = Math.max(1, input.travelFeedMmMin)
  const burnSeconds = (input.burnLengthMm / burnFeed) * 60
  const travelSeconds = (input.travelLengthMm / travelFeed) * 60
  return burnSeconds + travelSeconds + Math.max(0, input.laserToggles) * TOGGLE_SECONDS
}
