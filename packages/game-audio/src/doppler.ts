import type { Vec3 } from '@adatechnology/game-contracts'

/** Metres per second of sound in air at 20 °C. */
export const SOUND_SPEED = 343
/** The pitch a moving source can be pushed to, either way: a source near the speed of sound would otherwise shoot to the singularity. */
export const DOPPLER_RANGE = [0.5, 2] as const

export type DopplerInput = {
  readonly source: Vec3
  /** Metres per second of the source. */
  readonly sourceVelocity: Vec3
  readonly listener: Vec3
  /** Metres per second of the listener (default still). */
  readonly listenerVelocity?: Vec3 | undefined
}

/**
 * The playback rate the Doppler effect gives a moving source: `(c + v_listener·u) / (c + v_source·u)`, `u` the unit vector from the listener to the
 * source. Coming closer it plays higher (above 1), going away lower (below 1); across the line of sight, unchanged.
 */
export function dopplerRate(input: DopplerInput): number {
  const dx = input.source[0] - input.listener[0]
  const dy = input.source[1] - input.listener[1]
  const dz = input.source[2] - input.listener[2]
  const distance = Math.hypot(dx, dy, dz)
  if (distance < 1e-6) return 1
  const sourceAway = (input.sourceVelocity[0] * dx + input.sourceVelocity[1] * dy + input.sourceVelocity[2] * dz) / distance
  const listener = input.listenerVelocity
  const listenerToward = listener ? (listener[0] * dx + listener[1] * dy + listener[2] * dz) / distance : 0
  const rate = (SOUND_SPEED + listenerToward) / Math.max(1e-6, SOUND_SPEED + sourceAway)
  return Math.max(DOPPLER_RANGE[0], Math.min(DOPPLER_RANGE[1], rate))
}
