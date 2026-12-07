import { SMOKE_COLORS } from '../constants'
import type { VfxCore } from '../core'
import { OrderedPool } from '../pool'
import type { RandomStream } from '../random'
import { addPuff } from '../spawn'

import type { SmokeTrail, TrailFollow } from './trail-types'

export type { SmokeTrail, TrailFollow } from './trail-types'

export type TrailInit = Partial<Pick<SmokeTrail, 'spacing' | 'radius' | 'growTo' | 'life' | 'heat' | 'color' | 'source'>> & { readonly follow: TrailFollow }

/** The motor smoke of a rocket: a puff every 25 cm, 6 cm wide at the nozzle and 6 times that as it cools, lasting 2.4 to 4 s (the owner's 4 s of smoke for a missile). */
const PUFFS_PER_DOUBLING = 160

export const TRAIL_DEFAULTS = { spacing: 0.25, radius: 0.06, growTo: 6, life: 3.2, heat: 0.55 } as const

export function createTrailPool(capacity: number, placeholder: RandomStream): OrderedPool<SmokeTrail> {
  return new OrderedPool<SmokeTrail>(capacity, () => ({
    x: 0, y: 0, z: 0, started: false, spacing: TRAIL_DEFAULTS.spacing, walked: 0, laid: 0, radius: TRAIL_DEFAULTS.radius, growTo: TRAIL_DEFAULTS.growTo, life: TRAIL_DEFAULTS.life,
    heat: TRAIL_DEFAULTS.heat, color: SMOKE_COLORS.white, follow: null, rng: placeholder, handle: 0, source: undefined,
  }))
}

export function addTrail(core: VfxCore, random: RandomStream, init: TrailInit, handle: number): SmokeTrail {
  const trail = core.trails.acquire()
  trail.started = false
  trail.walked = 0
  trail.laid = 0
  trail.spacing = Math.max(0.02, init.spacing ?? TRAIL_DEFAULTS.spacing)
  trail.radius = init.radius ?? TRAIL_DEFAULTS.radius
  trail.growTo = init.growTo ?? TRAIL_DEFAULTS.growTo
  trail.life = init.life ?? TRAIL_DEFAULTS.life
  trail.heat = init.heat ?? TRAIL_DEFAULTS.heat
  trail.color = init.color ?? SMOKE_COLORS.white
  trail.follow = init.follow
  trail.rng = random
  trail.handle = handle
  trail.source = init.source
  return trail
}

const spacingOf = (trail: SmokeTrail): number => trail.spacing * 2 ** Math.floor(trail.laid / PUFFS_PER_DOUBLING)

function layPuff(core: VfxCore, trail: SmokeTrail, x: number, y: number, z: number): void {
  trail.laid++
  if (!core.layers.smoke) return
  const random = trail.rng
  // past every doubling of the spacing the puff is born as much wider, so grown it still reaches the next one: the trail stays a line, never a row of dots
  const radius = trail.radius * (spacingOf(trail) / trail.spacing)
  const spread = radius * 0.4
  addPuff(core, random, {
    x: x + random.between(-spread, spread), y: y + random.between(-spread, spread), z: z + random.between(-spread, spread),
    vx: random.between(-0.15, 0.15), vy: random.between(0.1, 0.35), vz: random.between(-0.15, 0.15),
    s0: radius, s1: radius * trail.growTo * random.between(0.8, 1.2), sg: radius * 2, life: trail.life * random.between(0.75, 1.25),
    h0: trail.heat, hl: trail.heat * 0.3, drag: 1.2, buoy: 0.25, color: trail.color, kind: 0, wind: 0.6, source: trail.source,
  })
}

/** Each trail walks from where it laid its last puff to where its thing is now, laying a puff every `spacing` metres; a trail whose thing is gone is dropped. */
export function updateTrails(core: VfxCore): void {
  const pool = core.trails
  for (let index = pool.items.length - 1; index >= 0; index--) {
    const trail = pool.items[index]!
    const point = trail.follow?.() ?? null
    if (!point) {
      pool.removeAt(index)
      continue
    }
    const [x, y, z] = point
    if (!trail.started) {
      trail.started = true
      trail.x = x
      trail.y = y
      trail.z = z
      layPuff(core, trail, x, y, z)
      continue
    }
    const dx = x - trail.x
    const dy = y - trail.y
    const dz = z - trail.z
    const length = Math.hypot(dx, dy, dz)
    if (length <= 0) continue
    let last = -trail.walked
    for (let along = spacingOf(trail) - trail.walked; along <= length; along = last + spacingOf(trail)) {
      layPuff(core, trail, trail.x + (dx * along) / length, trail.y + (dy * along) / length, trail.z + (dz * along) / length)
      last = along
    }
    trail.walked = length - last
    trail.x = x
    trail.y = y
    trail.z = z
  }
}
