import type { VfxWorld } from '@adatechnology/game-vfx'

import type { FireStyle, Vec3 } from './types'

/** Seconds a volumetric fire is asked to last: it burns until the place stops being fed (`burn` not called again before its `until`). */
const PLACE_FIRE_CEILING_SECONDS = 3600
/** A call for the same key moved more than this share of the radius, or with a radius this much off, lights the fire again where it is now. */
const MOVED_SHARE = 0.5
const RESIZED_SHARE = 0.25
/** Smoke of a place on fire (a fuel stain, a patch of burning ground): grey, as the part fires of the renderer. */
const PLACE_SMOKE = 0x8a8a8a
/** `particles` style: flames per call and how fast they rise, and the chance a call lets off a puff of smoke. */
const PARTICLE_FLAMES = 3
const PARTICLE_SPEED = 1.6
const PARTICLE_SMOKE_CHANCE = 0.2

interface PlaceFire {
  point: Vec3
  radius: number
  until: number
  handle: number
}

/**
 * The fires that burn at a place for a while (a burning fuel stain, a fire zone, a patch of burning ground), drawn in the renderer's fire style (`FireStyle`): a
 * `volumetric` fire of the effects world that lasts while the place is fed, or `particles` let off at each call. The host says only where, how wide and for how long.
 */
export class PlaceFires {
  private readonly fires = new Map<string, PlaceFire>()

  constructor(private readonly vfx: VfxWorld, private readonly style: FireStyle, private readonly random: () => number) {}

  /** The place `key` burns at `point` (`radius` metres) for `seconds` more from `now`; call it again to keep it burning. */
  burn(key: string, point: Vec3, radius: number, seconds: number, now: number): void {
    if (this.style === 'particles') {
      this.particles(point, radius)
      return
    }
    const until = now + Math.max(0, seconds)
    const known = this.fires.get(key)
    if (known && Math.hypot(known.point[0] - point[0], known.point[1] - point[1], known.point[2] - point[2]) <= known.radius * MOVED_SHARE && Math.abs(known.radius - radius) <= known.radius * RESIZED_SHARE) {
      known.until = Math.max(known.until, until)
      return
    }
    if (known) this.vfx.stop(known.handle)
    const handle = this.vfx.fire({ point: [point[0], point[1], point[2]], radius, life: PLACE_FIRE_CEILING_SECONDS, smokeColor: PLACE_SMOKE, source: key })
    this.fires.set(key, { point: [point[0], point[1], point[2]], radius, until, handle })
  }

  /** The fires whose place was not fed past their time go out. */
  update(now: number): void {
    for (const [key, fire] of this.fires) if (fire.until < now) this.stop(key)
  }

  stop(key: string): void {
    const fire = this.fires.get(key)
    if (!fire) return
    this.vfx.stop(fire.handle)
    this.fires.delete(key)
  }

  clear(): void {
    for (const key of [...this.fires.keys()]) this.stop(key)
  }

  /** How many places burn now (volumetric style). */
  get size(): number {
    return this.fires.size
  }

  private particles(point: Vec3, radius: number): void {
    const angle = this.random() * Math.PI * 2
    const reach = Math.sqrt(this.random()) * radius
    this.vfx.burst('fire', [point[0] + Math.cos(angle) * reach, point[1] + 0.05, point[2] + Math.sin(angle) * reach], [0, 1, 0], PARTICLE_FLAMES, PARTICLE_SPEED)
    if (this.random() < PARTICLE_SMOKE_CHANCE) this.vfx.burst('smoke', [point[0], point[1] + 0.25, point[2]], [0, 1, 0], 1, 1, { color: PLACE_SMOKE })
  }
}
