export interface EstimateInput {
  burnLengthMm: number
  travelLengthMm: number
  burnFeedMmMin: number
  travelFeedMmMin: number
  /** Number of laser on/off transitions (each costs a small response allowance). */
  laserToggles: number
}

export interface JobPhaseEstimate {
  burnLengthMm: number
  travelLengthMm: number
  burnFeedMmMin: number
}

export interface JobEstimateInput {
  /** Raster first, then cut. Travel is charged at the machine's travel feed. */
  phases: ReadonlyArray<JobPhaseEstimate>
  travelFeedMmMin: number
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

/**
 * Estimate a multi-phase job (raster + cut). Each phase can run at its own
 * burn feed while travel is shared, matching how the serializer clamps feeds.
 */
export function estimateJobSeconds(input: JobEstimateInput): number {
  const travelFeed = Math.max(1, input.travelFeedMmMin)
  let seconds = 0

  for (const phase of input.phases) {
    const burnFeed = Math.max(1, phase.burnFeedMmMin)
    seconds += (phase.burnLengthMm / burnFeed) * 60
    seconds += (phase.travelLengthMm / travelFeed) * 60
  }

  return seconds + Math.max(0, input.laserToggles) * TOGGLE_SECONDS
}
