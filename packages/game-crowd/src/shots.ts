import { DAMAGE_PRESETS, TEAM_GAME_CALIBERS, pointsFromEnergy } from '@adatechnology/game-characters'
import type { RayHit, Vec3 } from '@adatechnology/game-contracts'

import { energyPast, pathThrough } from './body-passage'
import { DOWN_BODY_REACH, DOWN_BODY_SIZE, downBodyOf, isKnockedDown, rayMeetsDownBody } from './down-body'
import type { DownBodies } from './down-body'
import { hitStrengthOf } from './hit-reaction'
import { blowOnLimb, cutOfLimb, roundOnLimb, SKULL_HOLDS } from './limb-damage'
import { BALANCE_DEFAULTS } from './physics/options'
import type { CrowdStore } from './store'
import { BALANCE, MISSING } from './types'
import type { CrowdCaliber, CrowdDamageResult, CrowdHit, LimbSegment, Region } from './types'

/**
 * A shot against the bodies of the crowd: the ray meets an agent's skin or its posed segment capsules when the host draws it and says so (`bodyHit`, `bodyVolumes`), otherwise its cylinder or, knocked down, its
 * parts where they are as it falls, lies and gets up (`down-body.ts`: the head, the trunk and each limb, not a cylinder where it stood), the first one along the ray, and the hit is worked out the way the crowd hurts a body (`crowd.damage`): the region by the height and the side the ray meets it at, the points by the energy the round still
 * carries there (`pointsFromEnergy` of `game-characters`, the kit's damage rules), the calibre's class and skull range from the game's calibre table (`TEAM_GAME_CALIBERS`).
 * The crowd's own rules decide the rest: the head that kills, the limb that breaks, the death (a corpse that falls and stays: the drawing plays the fall).
 *
 * `shootThrough` is the whole path of a round in a world with destruction: the world's ray (`DestructionWorld.raycast`) first, so a wall between the gun and the body stops the round;
 * a body nearer than the wall takes it, and what the round has left past that body (`body-passage.ts`) goes on into whoever is behind and then into the world
 * (`DestructionWorld.shoot`: holes, dents, sparks).
 */

/** Metres: a body's radius, how tall it stands per unit of the store's `height`, how tall it is crawling or in the air. Design values, no source (a body's hit cylinder, chosen). */
export const CROWD_BODY = { radius: 0.28, standing: 1.75, down: 0.45 } as const
/** The share of a body's height over which the ray meets the head, the torso; under the torso, the legs. A torso hit farther than `armOut` metres off the middle is an arm. Design values, no
 * source (the cuts of a cylinder, not the anthropometry's segment lengths). */
const HEAD_FROM = 0.86
const TORSO_FROM = 0.5
const ARM_OUT = 0.17
/** Metres from the muzzle within which a load of shot is still one blow (design value). */
const VOLLEY_WITHIN = 4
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
  /** Millimetres across the projectile (default a 9 mm's): with the energy and the mass, how much of it a body takes. */
  readonly caliberMm?: number
  /** How much more it tears a limb than one bullet of its energy (default 1): the pellets of a charge go in side by side. */
  readonly tearing?: number
  /** Rounds that leave the muzzle with this one (default 1): near it they are one blow. */
  readonly volley?: number
  /** Energy left at a distance (the calibre's drag); default the muzzle energy all the way. */
  readonly energyAt?: (distance: number) => number
}

/** Where a ray meets a body: the agent, how far along the ray, the point and the region. */
export type CrowdRayHit = { readonly agent: number; readonly distance: number; readonly point: Vec3; readonly region: Region; readonly fatalHit?: boolean; readonly segment?: LimbSegment; /** The eyes in its way (`CrowdHit.eyes`). */ readonly eyes?: number }
export type CrowdShotHit = CrowdRayHit & CrowdDamageResult & { readonly amount: number }

export type CrowdRayOptions = {
  /** The height of the ground under a body (the terrain); default 0. */
  readonly groundAt?: (x: number, z: number) => number
  /** Metres the ray reaches (default 400). */
  readonly maxDistance?: number
  /** Where the parts of a body knocked down are, for the ones the host does not draw (default the knockouts of game-characters; `shootCrowd` takes its crowd's). */
  readonly bodies?: DownBodies
  /** Optional visible anatomical hit volumes for each agent. `undefined` uses the body the crowd knows; an empty list means no visible hittable body. */
  readonly bodyVolumes?: (agent: number) => readonly CrowdShotBodyVolume[] | undefined
  /**
   * Where the ray meets agent `agent` as it is drawn (its skin), `null` when it passes by it: this rules over `bodyVolumes`. `undefined`: that body is not drawn, its volumes answer.
   */
  readonly bodyHit?: (agent: number, origin: Vec3, direction: Vec3) => CrowdBodyHit | null | undefined
  /** Bodies the ray passes as if they were not there, by the `identity` of the store. */
  readonly passes?: ReadonlySet<number>
  /** Extra reach in metres for a detailed pose that extends beyond the default broad phase. */
  readonly bodyVolumeReach?: number
}

/** Where a ray meets the skin of a body. */
export type CrowdBodyHit = { readonly region: Region; readonly distance: number; readonly fatalHit?: boolean; /** The piece of the limb, on a limb. */ readonly segment?: LimbSegment; /** The eyes in the way of the ray (`CrowdHit.eyes`), on a head. */ readonly eyes?: number }

/** `onHit`: the body met and where, before the hit hurts it (a body that dies of it leaves its row of the store). */
export type CrowdShotOptions = CrowdRayOptions & { readonly onHit?: (hit: CrowdRayHit) => void }

/** A visible segment hit volume in world coordinates. `fatalHit` distinguishes cranium from jaw within region 0. */
export type CrowdShotBodyVolume = { readonly region: Region; readonly start: Vec3; readonly end: Vec3; readonly radius: number; readonly fatalHit?: boolean; readonly retained?: boolean; /** The piece of the limb it is (default 0). */ readonly segment?: LimbSegment }

const DEFAULT_REACH = 400

const points = new Float64Array(DOWN_BODY_SIZE)
const from = new Float64Array(3)
const way = new Float64Array(3)
const met: { distance: number; region: Region } = { distance: 0, region: 0 }

/** The first body of the crowd the ray meets within `maxDistance`, or null. Reads the store only. */
export function rayHitCrowd(store: CrowdStore, origin: Vec3, direction: Vec3, options: CrowdRayOptions = {}): CrowdRayHit | null {
  if (options.bodyVolumes || options.bodyHit) return rayHitCrowdVolumes(store, origin, direction, options)
  return rayHitCrowdLegacy(store, origin, direction, options)
}

function rayHitCrowdLegacy(store: CrowdStore, origin: Vec3, direction: Vec3, options: CrowdRayOptions = {}, onlyAgent?: number): CrowdRayHit | null {
  const reach = options.maxDistance ?? DEFAULT_REACH
  const [ox, oy, oz] = origin
  const [dx, dy, dz] = direction
  const a = dx * dx + dz * dz
  if (a < 1e-9) return null
  const bodies = options.bodies ?? BALANCE_DEFAULTS.bodies
  way.set(direction)
  let best = -1
  let bestT = reach
  let bestRegion: Region = 1
  const firstAgent = onlyAgent ?? 0
  const endAgent = onlyAgent === undefined ? store.n : onlyAgent + 1
  for (let i = firstAgent; i < endAgent; i++) {
    if (options.passes?.has(store.identity[i]!)) continue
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
      const missing = store.missing[i] ?? 0
      downBodyOf(store, i, bodies, points)
      from[0] = fx
      from[1] = oy - base
      from[2] = fz
      if (!rayMeetsDownBody(points, store.height[i] || 1, from, way, met, missing ? (region) => missingRegion(missing, region) : undefined) || met.distance >= bestT) continue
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
    const share = (oy + t * dy - base) / Math.max(1e-6, top - base)
    const region = regionOf(store, i, ox + dx * along - x, oz + dz * along - z, share)
    if (missingRegion(store.missing[i] ?? 0, region)) continue
    best = i
    bestT = t
    bestRegion = region
  }
  if (best < 0) return null
  const point: Vec3 = [ox + dx * bestT, oy + dy * bestT, oz + dz * bestT]
  // how far the ray's line passes from the body's middle, and to which side: the nearest point of the line (seen from above) to the body's axis
  return { agent: best, distance: bestT, point, region: bestRegion }
}

/** First visible segment capsule intersected by the ray. Anatomical providers may leave gaps where a member is absent. */
function rayHitCrowdVolumes(store: CrowdStore, origin: Vec3, direction: Vec3, options: CrowdRayOptions): CrowdRayHit | null {
  const reach = options.maxDistance ?? DEFAULT_REACH
  let bestAgent = -1
  let bestDistance = reach
  let bestRegion: Region = 1
  let bestFatalHit: boolean | undefined
  let bestSegment: LimbSegment | undefined
  let bestEyes = 0
  const [ox, oy, oz] = origin
  for (let agent = 0; agent < store.n; agent++) {
    if (options.passes?.has(store.identity[agent]!)) continue
    if (!rayMayMeetAgent(store, agent, origin, direction, bestDistance, options)) continue
    const skin = options.bodyHit?.(agent, origin, direction)
    if (skin !== undefined) {
      if (skin && skin.distance < bestDistance) {
        bestAgent = agent
        bestDistance = skin.distance
        bestRegion = skin.region
        bestFatalHit = skin.fatalHit
        bestSegment = skin.segment
        bestEyes = skin.eyes ?? 0
      }
      continue
    }
    const volumes = options.bodyVolumes?.(agent)
    if (volumes === undefined) {
      // A provider can opt an individual body into the legacy collision while supplying detailed volumes for others.
      const fallback = rayHitCrowdLegacyAgent(store, agent, origin, direction, bestDistance, options)
      if (fallback && fallback.distance < bestDistance) {
        bestAgent = agent
        bestDistance = fallback.distance
        bestRegion = fallback.region
        bestFatalHit = undefined
        bestSegment = undefined
        bestEyes = 0
      }
      continue
    }
    const missing = store.missing[agent] ?? 0
    for (const volume of volumes) {
      if (volume.radius <= 0 || missingVolume(missing, volume)) continue
      const t = rayCapsuleDistance(origin, direction, volume.start, volume.end, volume.radius)
      if (t === null || t < 0 || t >= bestDistance) continue
      bestAgent = agent
      bestDistance = t
      bestRegion = volume.region
      bestFatalHit = volume.fatalHit
      bestSegment = volume.segment
      bestEyes = 0
    }
  }
  if (bestAgent < 0) return null
  return { agent: bestAgent, distance: bestDistance, point: [ox + direction[0] * bestDistance, oy + direction[1] * bestDistance, oz + direction[2] * bestDistance], region: bestRegion, ...(bestFatalHit === undefined ? {} : { fatalHit: bestFatalHit }), ...(bestSegment === undefined || bestRegion < 1 ? {} : { segment: bestSegment }), ...(bestEyes ? { eyes: bestEyes } : {}) }
}

/** Conservative sphere broad phase around the body axis, before the pose callback runs. */
function rayMayMeetAgent(store: CrowdStore, agent: number, origin: Vec3, direction: Vec3, reach: number, options: CrowdRayOptions): boolean {
  const down = store.crawl[agent] === 1 || store.balance[agent] === BALANCE.FALLEN || store.balance[agent] === BALANCE.THROWN
  const height = down ? CROWD_BODY.down : CROWD_BODY.standing * (store.height[agent] ?? 1)
  const base = (store.y[agent] ?? 0) + (options.groundAt?.(store.x[agent] ?? 0, store.z[agent] ?? 0) ?? 0)
  const cx = store.x[agent] ?? 0
  const cy = base + height / 2
  const cz = store.z[agent] ?? 0
  // Full body height plus 0.3 m covers the standing body and ordinary outstretched arms; hosts with wider poses can opt in to more.
  const reachOfIt = isKnockedDown(store, agent) ? DOWN_BODY_REACH * (store.height[agent] || 1) + CROWD_BODY.down : 0
  const radius = Math.max(reachOfIt, Math.max(CROWD_BODY.standing, height) + 0.3) + Math.max(0, options.bodyVolumeReach ?? 0)
  const ox = origin[0] - cx, oy = origin[1] - cy, oz = origin[2] - cz
  const projection = ox * direction[0] + oy * direction[1] + oz * direction[2]
  const perpendicular2 = ox * ox + oy * oy + oz * oz - projection * projection
  if (perpendicular2 > radius * radius) return false
  const halfChord = Math.sqrt(Math.max(0, radius * radius - perpendicular2))
  return -projection + halfChord >= 0 && -projection - halfChord <= reach
}

function missingRegion(missing: number, region: Region): boolean {
  if (region === 0) return (missing & MISSING.SKULL) !== 0
  if (region === 2) return (missing & MISSING.ARM_L) !== 0
  if (region === 3) return (missing & MISSING.ARM_R) !== 0
  if (region === 4) return (missing & MISSING.LEG_L) !== 0
  if (region === 5) return (missing & MISSING.LEG_R) !== 0
  return false
}

function missingVolume(missing: number, volume: CrowdShotBodyVolume): boolean {
  if (volume.region === 0 && volume.fatalHit === false && (missing & MISSING.JAW) !== 0) return true
  return !volume.retained && (missingRegion(missing, volume.region) || (volume.segment ?? 0) >= cutOfLimb(missing, volume.region))
}

/** Ray intersection with a finite capsule; direction is expected to be unit length, as for game weapons. */
function rayCapsuleDistance(origin: Vec3, direction: Vec3, start: Vec3, end: Vec3, radius: number): number | null {
  const baX = end[0] - start[0], baY = end[1] - start[1], baZ = end[2] - start[2]
  const oaX = origin[0] - start[0], oaY = origin[1] - start[1], oaZ = origin[2] - start[2]
  const baba = baX * baX + baY * baY + baZ * baZ
  if (baba > 1e-12) {
    const projection = Math.max(0, Math.min(1, (oaX * baX + oaY * baY + oaZ * baZ) / baba))
    const px = oaX - projection * baX, py = oaY - projection * baY, pz = oaZ - projection * baZ
    if (px * px + py * py + pz * pz <= radius * radius) return 0
  } else if (oaX * oaX + oaY * oaY + oaZ * oaZ <= radius * radius) return 0
  const bard = baX * direction[0] + baY * direction[1] + baZ * direction[2]
  const baoa = baX * oaX + baY * oaY + baZ * oaZ
  const rdoa = direction[0] * oaX + direction[1] * oaY + direction[2] * oaZ
  const oaoa = oaX * oaX + oaY * oaY + oaZ * oaZ
  const aa = baba - bard * bard
  const bb = baba * rdoa - baoa * bard
  const cc = baba * oaoa - baoa * baoa - radius * radius * baba
  const hh = bb * bb - aa * cc
  if (hh >= 0 && Math.abs(aa) > 1e-12) {
    const t = (-bb - Math.sqrt(hh)) / aa
    const y = baoa + t * bard
    if (t >= 0 && y > 0 && y < baba) return t
  }
  const first = raySphereDistance(origin, direction, start, radius)
  const second = raySphereDistance(origin, direction, end, radius)
  if (first === null) return second
  if (second === null) return first
  return Math.min(first, second)
}

function raySphereDistance(origin: Vec3, direction: Vec3, center: Vec3, radius: number): number | null {
  const ox = origin[0] - center[0], oy = origin[1] - center[1], oz = origin[2] - center[2]
  const b = ox * direction[0] + oy * direction[1] + oz * direction[2]
  const c = ox * ox + oy * oy + oz * oz - radius * radius
  const h = b * b - c
  if (h < 0) return null
  const near = -b - Math.sqrt(h)
  return near >= 0 ? near : -b + Math.sqrt(h) >= 0 ? -b + Math.sqrt(h) : null
}

function rayHitCrowdLegacyAgent(store: CrowdStore, agent: number, origin: Vec3, direction: Vec3, reach: number, options: CrowdRayOptions): CrowdRayHit | null {
  return rayHitCrowdLegacy(store, origin, direction, { ...options, maxDistance: reach }, agent)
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
export function shootCrowd(crowd: ShotCrowd, shot: CrowdShot, options: CrowdShotOptions = {}): CrowdShotHit | null {
  const hit = rayHitCrowd(crowd.store, shot.origin, shot.direction, crowd.downBodies ? { bodies: crowd.downBodies, ...options } : options)
  if (!hit) return null
  options.onHit?.(hit)
  return hurtBy(crowd, shot, hit, shot.energyAt ? shot.energyAt(hit.distance) : shot.energy)
}

const hurtBy = (crowd: ShotCrowd, shot: CrowdShot, hit: CrowdRayHit, energy: number): CrowdShotHit => {
  const amount = pointsFromEnergy(energy, DAMAGE_PRESETS.kit)
  const result = crowd.damage(hit.agent, { region: hit.region, amount, distance: hit.distance, caliber: crowdCaliberOf(shot.caliberId, shot.energy), limb: roundOnLimb(energy, shot.mass, shot.tearing), ...(hit.segment === undefined ? {} : { segment: hit.segment }), ...(hit.eyes ? { eyes: hit.eyes } : {}), ...(hit.fatalHit === undefined ? {} : { fatalHit: hit.fatalHit && !(hit.eyes && energy < SKULL_HOLDS.round) }), impact: { point: hit.point, direction: shot.direction, strength: hitStrengthOf(energy, shot.mass), ...(shot.volley && hit.distance <= VOLLEY_WITHIN ? { volley: shot.volley } : {}) } })
  return { ...hit, ...result, amount }
}

/** A body in the way of a round that is not one of the crowd's rows (a corpse on the floor), and where. */
export type RoundObstacle = { readonly distance: number; readonly region: Region }
/** A round meets a body with `energy` joules; `left`: what it comes out of the other side with, 0 when it stays in. */
export type RoundPassage<O extends RoundObstacle = RoundObstacle> = { readonly energy: number; readonly left: number } & ({ readonly hit: CrowdRayHit; readonly obstacle?: never } | { readonly obstacle: O; readonly hit?: never })

export type CrowdRoundOptions<O extends RoundObstacle = RoundObstacle> = Omit<CrowdShotOptions, 'onHit' | 'passes'> & {
  /** The first of the other bodies past `from` metres of the ray and before `to`; asked again past each body met. */
  readonly obstacleAt?: (from: number, to: number) => O | null
  /** What stops a round in this body whatever it carries (a vest, a helmet). */
  readonly isStoppedBy?: (hit: CrowdRayHit) => boolean
  /** A body met, before the hit hurts it (a body that dies of it leaves its row of the store). */
  readonly onBody?: (passage: RoundPassage<O>) => void
}

export type CrowdRound = {
  /** The bodies of the crowd it hurt, in the order it met them. */
  readonly hits: readonly CrowdShotHit[]
  /** Joules it still has past the last body (its own when it met none), 0: it stopped in one; and the metres of the ray from which it goes on. */
  readonly left: number
  readonly from: number
}

/** Bodies one round goes through at the most. */
const MOST_BODIES = 8

/** How far through the body the round goes, from where it meets it: measured on the skin drawn, by the ray that comes back the other way. */
const measuredPath = (shot: CrowdShot, hit: CrowdRayHit, bodyHit: CrowdRayOptions['bodyHit']): number | undefined => {
  if (!bodyHit) return undefined
  const beyond = 1
  const at = hit.distance + beyond
  const back = bodyHit(hit.agent, alongRay(shot, at), [-shot.direction[0], -shot.direction[1], -shot.direction[2]])
  return back ? beyond - back.distance : undefined
}
const alongRay = ({ origin, direction }: CrowdShot, metres: number): Vec3 => [origin[0] + direction[0] * metres, origin[1] + direction[1] * metres, origin[2] + direction[2] * metres]

/** A round's whole way through the bodies up to `maxDistance`: each takes what it takes of it, and the one behind gets the rest. */
export function shootBodies<O extends RoundObstacle = RoundObstacle>(crowd: ShotCrowd, shot: CrowdShot, options: CrowdRoundOptions<O> = {}): CrowdRound {
  const reach = options.maxDistance ?? DEFAULT_REACH
  const passes = new Set<number>()
  const hits: CrowdShotHit[] = []
  let share = 1
  let from = 0
  for (let met = 0; met < MOST_BODIES; met++) {
    const obstacle = options.obstacleAt?.(from, reach) ?? null
    const hit = rayHitCrowd(crowd.store, shot.origin, shot.direction, { ...(crowd.downBodies ? { bodies: crowd.downBodies } : {}), ...options, maxDistance: obstacle?.distance ?? reach, passes })
    const body = hit ?? obstacle
    if (!body) break
    const energy = (shot.energyAt ? shot.energyAt(body.distance) : shot.energy) * share
    const metres = pathThrough(body.region, hit ? measuredPath(shot, hit, options.bodyHit) : undefined)
    const left = hit && options.isStoppedBy?.(hit) ? 0 : energyPast(energy, body.region, metres, shot.mass, shot.caliberMm)
    options.onBody?.(hit ? { hit, energy, left } : { obstacle: obstacle!, energy, left })
    if (hit) {
      passes.add(crowd.store.identity[hit.agent]!)
      hits.push(hurtBy(crowd, shot, hit, energy))
    }
    from = Math.max(from, body.distance + metres)
    if (left === 0) return { hits, left: 0, from }
    share *= left / energy
  }
  return { hits, left: (shot.energyAt ? shot.energyAt(from) : shot.energy) * share, from }
}

/** A hand weapon's blow as its own data declares it (`game-weapons`: the action of a melee weapon and its mass). */
export type BladeBlow = {
  readonly damage: string
  readonly energy: number
  readonly mass: number
  /** False for a bare hand or a foot (default true). */
  readonly isHard?: boolean
  readonly region: Region
  /** The piece of the limb it lands on (default 0). */
  readonly segment?: LimbSegment
  /** The eyes in the way of the weapon (`CrowdHit.eyes`). */
  readonly eyes?: number
  readonly point: readonly [number, number, number]
  readonly direction: readonly [number, number, number]
}

/** The share of a blow that cuts, by its kind of damage: an edge parts a limb, a point goes in without parting it, a blunt face breaks. */
const CUT_SHARE: Readonly<Record<string, number>> = { slash: 1, chop: 1, stab: 0.3, pierce: 0.3, blunt: 0 }

/** A blow of a hand weapon on agent `agent`: its damage, its cut and the jerk of the part hit, down the same path as a round's. */
export function bladeHit(crowd: ShotCrowd, agent: number, blow: BladeBlow) {
  const amount = pointsFromEnergy(blow.energy, DAMAGE_PRESETS.kit)
  return crowd.damage(agent, { region: blow.region, amount, distance: 1, cut: CUT_SHARE[blow.damage] ?? 0, limb: blowOnLimb(blow.damage, blow.energy, blow.isHard), ...(blow.segment === undefined ? {} : { segment: blow.segment }), ...(blow.eyes && CUT_SHARE[blow.damage] ? { eyes: blow.eyes, ...(CUT_SHARE[blow.damage] === 1 && blow.energy < SKULL_HOLDS.edge ? { fatalHit: false } : {}) } : {}), impact: { point: blow.point, direction: blow.direction, strength: hitStrengthOf(blow.energy, blow.mass * 1000) } })
}

/** What the round's path needs of a world with destruction (`DestructionWorld` of `game-destruction` is one). */
export type ShotWorld = {
  raycast(origin: Vec3, direction: Vec3, maxDistance?: number): RayHit | null
  shoot(origin: Vec3, direction: Vec3, energy: number, caliber: number, source?: string): unknown
}

/** A round of `game-weapons` (`Shot`): the crowd's fields and the bullet's diameter the world's ballistics read. */
export type WorldShot = CrowdShot & { readonly caliber: number }

/**
 * The round's whole path: the bodies nearer than the first thing of the world take it one after the other (`shootBodies`), and what is left goes on into the world, from past the last one.
 * Answers the first body hit, or null.
 */
export function shootThrough(crowd: ShotCrowd, world: ShotWorld, shot: WorldShot, options: Omit<CrowdRoundOptions, 'maxDistance'> & { readonly maxDistance?: number; readonly source?: string } = {}): CrowdShotHit | null {
  const reach = options.maxDistance ?? DEFAULT_REACH
  const wall = world.raycast(shot.origin, shot.direction, reach)
  const { hits, left, from } = shootBodies(crowd, { caliberMm: shot.caliber, ...shot }, { ...options, maxDistance: wall?.distance ?? reach })
  if (left > 0) world.shoot(from > 0 ? alongRay(shot, Math.min(from, wall?.distance ?? reach)) : shot.origin, shot.direction, left, shot.caliber, options.source)
  return hits[0] ?? null
}
