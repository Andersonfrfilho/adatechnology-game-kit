/** The state of a smoke trail, apart from its emitter so the core holds trails without importing what lays them. */
import type { Rgb } from '../color'
import type { RandomStream } from '../random'

/** Where the thing the trail follows is now, asked once a frame; `null` once it is gone (the trail stops laying smoke and the puffs it laid live on). */
export type TrailFollow = () => readonly [number, number, number] | null

/**
 * Smoke laid along the path of something that flies (a rocket's motor, a burning flare): puffs of the world's 3D smoke, one every `spacing` metres of the path walked since the last
 * frame, so a fast round leaves an unbroken trail however far it goes in a frame. The puffs stay where they were laid, widen and drift up as they cool.
 */
export interface SmokeTrail {
  /** Where the last puff was laid. */
  x: number
  y: number
  z: number
  started: boolean
  /** Metres of the path between two puffs. */
  spacing: number
  /** Metres walked since the last puff. */
  walked: number
  /** Puffs laid so far: past every `PUFFS_PER_DOUBLING` the spacing doubles, so a round flying hundreds of metres stays within the pool (far away, the puffs are small on the screen anyway). */
  laid: number
  /** Radius of a puff as it is born (m); it widens to `growTo` times that. */
  radius: number
  growTo: number
  /** Seconds a puff lives. */
  life: number
  /** How hot the smoke is born, 0 (cold, grey) to 1 (glowing): a motor's exhaust is born hot. */
  heat: number
  color: Rgb
  follow: TrailFollow | null
  rng: RandomStream
  handle: number
  source: string | undefined
}
