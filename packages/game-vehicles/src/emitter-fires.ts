import type { EffectPose, SustainedSource } from '@adatechnology/game-contracts'

import { SMOKE_LOOKS, SmokeCause, smokeCauseOfEmitter } from './engine-smoke'

type Vec3 = [number, number, number]

/** Width of a plume by cause, against the household's smoke: coolant steam is thin and short, a fire of fuel or rubber is the full column. */
const PLUME_OF_CAUSE: Readonly<Record<SmokeCause, number>> = { [SmokeCause.STEAM]: 0.5, [SmokeCause.OIL]: 0.6, [SmokeCause.FIRE]: 0.75 }
/** Puffs a second the flames of a vehicle fire give off themselves, over the smoke emitters near it. */
const FLAME_SMOKE = 0.25
/** A smoke source at this many puffs a second of the old emitter gives the SDK's full plume. */
const FULL_PLUME_RATE = 6
const MIN_INTENSITY = 0.25
/** The flames of a part that flew off are about this wide, metres. */
export const TRAIL_FIRE_SIZE = 0.5

/** A lasting fire's numbers, rewritten in place every frame: a fire that burns on allocates nothing, and the host follows `track` (`pos` moves with the vehicle). */
export interface BurningSource extends SustainedSource {
  key: string
  kind: 'fire' | 'smoke'
  pos: Vec3
  size: number
  intensity: number
  smokeColor?: number
  smokeScale?: number
  ownSmoke?: number
  life?: number
  track: () => EffectPose | null
}

export function createBurningSource(key: string): BurningSource {
  const pos: Vec3 = [0, 0, 0]
  const pose: EffectPose = { point: pos }
  return { key, kind: 'fire', pos, size: 1, intensity: 1, track: () => pose }
}

/** What one emitter (`kit.addEmitter`) asks of the SDK's fire: its kind, how hard it smokes (by the damage of its source, 0 to 1, when it is a matter of damage) and for how long it has fuel. */
/** What `describeEmitterFire` reads of a `VehicleEmitter` (`api.ts`): its size, fuel left, kind and rate; typed here so the fires stay out of the api's import cycle. */
export type EmitterFireSource = { readonly s: number; readonly left?: number; readonly kind: string; readonly rate: number }

export function describeEmitterFire(source: BurningSource, emitter: EmitterFireSource, damage: number | undefined): void {
  source.size = emitter.s
  if (emitter.left === undefined) delete source.life
  else source.life = emitter.left
  const cause = smokeCauseOfEmitter(emitter.kind)
  if (cause === undefined) {
    source.kind = 'fire'
    source.ownSmoke = FLAME_SMOKE
    return
  }
  source.kind = 'smoke'
  source.smokeColor = SMOKE_LOOKS[cause].color
  source.smokeScale = PLUME_OF_CAUSE[cause]
  const damageShare = damage === undefined ? 1 : 0.25 + 0.75 * Math.min(1, Math.max(0, damage))
  source.intensity = Math.min(1, Math.max(MIN_INTENSITY, emitter.rate / FULL_PLUME_RATE) * damageShare)
}

/** The flames of a thing that is flying or lying burning, and the black smoke it trails. */
export function describeTrailFire(source: BurningSource, kind: 'fire' | 'smoke'): void {
  source.kind = kind
  source.size = TRAIL_FIRE_SIZE
  source.intensity = 1
  source.smokeColor = SMOKE_LOOKS[SmokeCause.FIRE].color
  source.smokeScale = PLUME_OF_CAUSE[SmokeCause.FIRE]
  delete source.life
}
