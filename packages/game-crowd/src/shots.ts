import { DAMAGE_PRESETS, TEAM_GAME_CALIBERS, pointsFromEnergy, skeleton } from '@adatechnology/game-characters'
import type { RayHit, Vec3 } from '@adatechnology/game-contracts'

import { DOWN_BODY_REACH, DOWN_BODY_SIZE, downBodyOf, isKnockedDown, rayMeetsDownBody } from './down-body'
import type { DownBodies } from './down-body'
import { hitStrengthOf } from './hit-reaction'
import type { CrowdStore } from './store'
import { BALANCE } from './types'
import type { CrowdCaliber, CrowdDamageResult, CrowdHit, Region } from './types'

/**
 * A shot against the bodies of the crowd: the ray meets an agent's body (a vertical capsule standing on the ground where the agent is, as tall as its `height`), the first one along the
 * ray, and the hit is worked out the way the crowd hurts a body (`crowd.damage`): the region by the height and the side the ray meets it at, the points by the energy the round still
 * carries there (`pointsFromEnergy` of `game-characters`, the kit's damage rules), the calibre's class and skull range from the game's calibre table (`TEAM_GAME_CALIBERS`).
 * A body knocked down is met where its parts are as it falls, lies and gets up (`down-body.ts`): the head, the trunk and each limb, not a cylinder where it stood.
 * The crowd's own rules decide the rest: the head that kills, the limb that breaks, the death (a corpse that falls and stays: the drawing plays the fall).
 *
 * `shootThrough` is the whole path of a round in a world with destruction: the world's ray (`DestructionWorld.raycast`) first, so a wall between the gun and the body stops the round;
 * a body nearer than the wall takes it and the round stops there; no body hit, the round goes on into the world (`DestructionWorld.shoot`: holes, dents, sparks).
 */

/** Metres: a body's radius, how tall it stands per unit of the store's `height`, how tall it is crawling or in the air. Design values, no source (a body's hit cylinder, chosen). */
export const CROWD_BODY = { radius: 0.28, standing: 1.75, down: 0.45 } as const
/** The share of a body's height over which the ray meets the head, the torso; under the torso, the legs. A torso hit farther than `armOut` metres off the middle is an arm. Design values, no
 * source (the cuts of a cylinder, not the anthropometry's segment lengths). */
const HEAD_FROM = 0.86
const TORSO_FROM = 0.5
const ARM_OUT = 0.17
/** Muzzle energy over which an unknown calibre counts as a rifle's (joules). */
const RIFLE_JOULES = 1000

/** A round as `game-weapons` fires it (`Shot` of `game-contracts` is one). */
export type CrowdShot = {
  readonly origin: Vec3
  /** Unit vector. */
  readonly direction: Vec3
  /** Muzzle energy, joules. */
  readonly energy: number
  /** snake_case calibre id (`9x19`, `545x39`...), for the calibre's class and skull range. */
  readonly caliberId?: string
  /** Grams of the projectile (default a 9 mm's): with the energy, how hard it shakes the body. */
  readonly mass?: number
  /** Energy left at a distance (the calibre's drag); default the muzzle energy all the way. */
  readonly energyAt?: (distance: number) => number
}

/** Where a ray meets a body: the agent, how far along the ray, the point and the region. */
export type CrowdRayHit = { readonly agent: number; readonly distance: number; readonly point: Vec3; readonly region: Region }
export type CrowdShotHit = CrowdRayHit & CrowdDamageResult & { readonly amount: number }

export type CrowdRayOptions = {
  /** The height of the ground under a body (the terrain); default 0. */
  readonly groundAt?: (x: number, z: number) => number
  /** Metres the ray reaches (default 400). */
  readonly maxDistance?: number
  /** Where the parts of a body knocked down are (default the knockouts of game-characters; `shootCrowd` takes its crowd's). */
  readonly bodies?: DownBodies
}

const DEFAULT_REACH = 400

const points = new Float64Array(DOWN_BODY_SIZE)
const from = new Float64Array(3)
const way = new Float64Array(3)
const met: { distance: number; region: Region } = { distance: 0, region: 0 }

/** The first body of the crowd the ray meets within `maxDistance`, or null. Reads the store only. */
export function rayHitCrowd(store: CrowdStore, origin: Vec3, direction: Vec3, options: CrowdRayOptions = {}): CrowdRayHit | null {
  const reach = options.maxDistance ?? DEFAULT_REACH
  const [ox, oy, oz] = origin
  const [dx, dy, dz] = direction
  const a = dx * dx + dz * dz
  if (a < 1e-9) return null
  let best = -1
  let bestT = reach
  let bestY = 0
  let bestRegion: Region | null = null
  const bodies = options.bodies ?? skeleton.KNOCKOUT_BODIES
  way.set(direction)
  for (let i = 0; i < store.n; i++) {
    const x = store.x[i] ?? 0
    const z = store.z[i] ?? 0
    const fx = ox - x
    const fz = oz - z
    const isLying = isKnockedDown(store, i)
    const radius = isLying ? DOWN_BODY_REACH * (store.height[i] || 1) : CROWD_BODY.radius
    // quick reject: the body is farther from the origin than the best hit so far, or behind it
    const along = -(fx * dx + fz * dz) / a
    if (along * Math.sqrt(a) < -radius || along * Math.sqrt(a) > bestT + radius) continue
    const b = 2 * (fx * dx + fz * dz)
    const c = fx * fx + fz * fz - radius * radius
    const disc = b * b - 4 * a * c
    if (disc < 0) continue
    const root = Math.sqrt(disc)
    const t0 = (-b - root) / (2 * a)
    const t1 = (-b + root) / (2 * a)
    if (t1 < 0) continue
    const base = (options.groundAt?.(x, z) ?? 0) + (store.y[i] ?? 0)
    if (isLying) {
      downBodyOf(store, i, bodies, points)
      from[0] = fx
      from[1] = oy - base
      from[2] = fz
      if (!rayMeetsDownBody(points, store.height[i] || 1, from, way, met) || met.distance >= bestT) continue
      best = i
      bestT = met.distance
      bestRegion = met.region
      continue
    }
    const isDown = store.crawl[i] === 1 || store.balance[i] === BALANCE.THROWN
    const top = base + (isDown ? CROWD_BODY.down : CROWD_BODY.standing * (store.height[i] ?? 1))
    const enter = Math.max(0, t0)
    const yEnter = oy + enter * dy
    const yExit = oy + t1 * dy
    let t: number
    if (yEnter >= base && yEnter <= top) t = enter
    else if (yEnter > top && yExit <= top && dy < 0) t = (top - oy) / dy
    else if (yEnter < base && yExit >= base && dy > 0) t = (base - oy) / dy
    else continue
    if (t >= bestT) continue
    best = i
    bestT = t
    bestRegion = null
    bestY = (oy + t * dy - base) / Math.max(1e-6, top - base)
  }
  if (best < 0) return null
  const point: Vec3 = [ox + dx * bestT, oy + dy * bestT, oz + dz * bestT]
  if (bestRegion !== null) return { agent: best, distance: bestT, point, region: bestRegion }
  // how far the ray's line passes from the body's middle, and to which side: the nearest point of the line (seen from above) to the body's axis
  const along = -((ox - (store.x[best] ?? 0)) * dx + (oz - (store.z[best] ?? 0)) * dz) / a
  return { agent: best, distance: bestT, point, region: regionOf(store, best, ox + dx * along - (store.x[best] ?? 0), oz + dz * along - (store.z[best] ?? 0), bestY) }
}

/** The region of a body the ray meets: the head, the torso or an arm by how far off the middle (`offX`, `offZ`) the ray passes, a leg by the side. `share` is the height over the body's. */
function regionOf(store: CrowdStore, agent: number, offX: number, offZ: number, share: number): Region {
  const yaw = store.yaw[agent] ?? 0
  // forward is (sin yaw, cos yaw); its right, with y up, is (-cos yaw, sin yaw)
  const isRight = offX * -Math.cos(yaw) + offZ * Math.sin(yaw) >= 0
  if (share >= HEAD_FROM) return 0
  if (share >= TORSO_FROM) return Math.hypot(offX, offZ) > ARM_OUT ? (isRight ? 3 : 2) : 1
  return isRight ? 5 : 4
}

const CALIBERS = new Map(TEAM_GAME_CALIBERS.map((entry) => [entry.id, entry]))

/** The calibre as the crowd reads it: the game's table, else a pistol's or a rifle's by the energy, its skull range 1 (the head always kills). */
export function crowdCaliberOf(caliberId: string | undefined, energy: number): CrowdCaliber {
  const entry = caliberId === undefined ? undefined : CALIBERS.get(caliberId)
  return { id: caliberId ?? 'unknown', class: entry?.class === 'rifle' || (!entry && energy > RIFLE_JOULES) ? 'rifle' : 'pistol', skull: entry?.skullRange ?? 1 }
}

/** What a shot needs of the crowd (`Crowd` of this package is one). */
export type ShotCrowd = { readonly store: CrowdStore; /** Where the parts of its bodies knocked down are (default the knockouts of game-characters). */ readonly downBodies?: DownBodies; damage(agent: number, hit: CrowdHit): CrowdDamageResult }

/** Fires a round at the crowd: the first body the ray meets takes it (the crowd's damage, by the energy left at that distance), or null when it meets none. */
export function shootCrowd(crowd: ShotCrowd, shot: CrowdShot, options: CrowdRayOptions = {}): CrowdShotHit | null {
  const hit = rayHitCrowd(crowd.store, shot.origin, shot.direction, crowd.downBodies ? { bodies: crowd.downBodies, ...options } : options)
  if (!hit) return null
  const energy = shot.energyAt ? shot.energyAt(hit.distance) : shot.energy
  const amount = pointsFromEnergy(energy, DAMAGE_PRESETS.kit)
  const result = crowd.damage(hit.agent, { region: hit.region, amount, distance: hit.distance, caliber: crowdCaliberOf(shot.caliberId, shot.energy), impact: { point: hit.point, direction: shot.direction, strength: hitStrengthOf(energy, shot.mass) } })
  return { ...hit, ...result, amount }
}

/** What the round's path needs of a world with destruction (`DestructionWorld` of `game-destruction` is one). */
export type ShotWorld = {
  raycast(origin: Vec3, direction: Vec3, maxDistance?: number): RayHit | null
  shoot(origin: Vec3, direction: Vec3, energy: number, caliber: number, source?: string): unknown
}

/** A round of `game-weapons` (`Shot`): the crowd's fields and the bullet's diameter the world's ballistics read. */
export type WorldShot = CrowdShot & { readonly caliber: number }

/** The round's whole path: a body nearer than the first thing of the world takes it and it stops there; else it goes on into the world. Answers the body hit, or null. */
export function shootThrough(crowd: ShotCrowd, world: ShotWorld, shot: WorldShot, options: CrowdRayOptions & { readonly source?: string } = {}): CrowdShotHit | null {
  const wall = world.raycast(shot.origin, shot.direction, options.maxDistance ?? DEFAULT_REACH)
  const hit = shootCrowd(crowd, shot, { ...options, maxDistance: wall ? wall.distance : (options.maxDistance ?? DEFAULT_REACH) })
  if (hit) return hit
  world.shoot(shot.origin, shot.direction, shot.energy, shot.caliber, options.source)
  return null
}
