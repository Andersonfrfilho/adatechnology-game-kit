import type { HitResult, Vec3 } from '@adatechnology/game-destruction'
import type { DestructionRenderer } from '@adatechnology/game-destruction-three'

/** What a round brings to what it strikes first: where it starts, its way (unit), its energy (J) and speed (m/s). */
export interface DebrisShotLine {
  readonly origin: Vec3
  readonly direction: Vec3
  readonly energy: number
  readonly speed: number
}

/** A round traced through the room (`traceShot` of the room): what it hit, from where and which way. */
export interface TracedShot {
  readonly results: HitResult[]
  readonly from: Vec3
  readonly direction: Vec3
  readonly entry: Vec3 | null
}

/** The least speed (m/s) the momentum of a round is reckoned at, as for a piece of the world (`shotPush`). */
const LEAST_SPEED = 80

/**
 * The debris a round meets before anything of the world (a brick a blast threw, flying or lying): the destruction world does not hold it, so it is asked of the renderer. The
 * round stops on it and gives it all its momentum at the point, and the renderer breaks it by its material (`strikeDebris`). Null when the round meets the world first, or none.
 */
export const createDebrisShot = (renderer: Pick<DestructionRenderer, 'debrisOnRay' | 'strikeDebris'>, worldDistance: (origin: Vec3, direction: Vec3, reach: number) => number | null, reach: number) =>
  (s: DebrisShotLine): TracedShot | null => {
    const debris = renderer.debrisOnRay(s.origin, s.direction, reach)
    if (!debris) return null
    const before = worldDistance(s.origin, s.direction, debris.distance)
    if (before !== null && before < debris.distance) return null
    const momentum = (2 * s.energy) / Math.max(LEAST_SPEED, s.speed)
    const impulse: Vec3 = [s.direction[0] * momentum, s.direction[1] * momentum, s.direction[2] * momentum]
    const broke = renderer.strikeDebris(debris.object, { point: debris.point, direction: s.direction, energy: s.energy, impulse })
    const result: HitResult = { object: debris.object, part: broke ? 'broken' : 'struck', point: debris.point, damage: 0, penetrated: false, exitEnergy: 0, events: [] }
    return { results: [result], from: s.origin, direction: s.direction, entry: null }
  }
