import { skeleton } from '@adatechnology/game-characters'

import { FALL_SIDE, FALL_SIDES, fallSideOf, liesOf as sideOfRoll, rollOf } from './fall-side'
import type { CrowdStore } from './store'
import { BALANCE } from './types'
import type { Corpse, Region } from './types'

/**
 * Where the parts of a body on the ground are, for whoever hits it or stands on it: its place in the store is where it stood, and it lies with its pelvis 0.6 to 0.7 m from there and its head
 * twice as far. One that rolls on (`store.rolling`), or that a roll left there (`ON_HIPS`), has its hips over its place. Read from constant tracks by the side it went down to and the seconds since (`DownBodies`): no clip, no draw, nothing kept, so it is the same on every thread and in every run.
 */
export type DownBodies = Readonly<Record<keyof typeof FALL_SIDE, skeleton.KnockoutBody>>

const AT = Object.fromEntries(skeleton.KNOCKOUT_BODY_POINTS.map((id, n) => [id, n * 3])) as Record<(typeof skeleton.KNOCKOUT_BODY_POINTS)[number], number>
export const DOWN_BODY_SIZE = skeleton.KNOCKOUT_BODY_POINTS.length * 3

/** Whether agent `i` is on the ground, or on its way there or up from it (one that crawls has a body of its own, and so has one in the air). */
export const isKnockedDown = (store: CrowdStore, i: number): boolean => store.balance[i] === BALANCE.FALLEN || store.balance[i] === BALANCE.GETTING_UP

/** The way agent `i` rolls on by (`rollOf`), or null. */
const rollingOf = (store: CrowdStore, i: number): ReturnType<typeof rollOf> | null => (store.rolling[i] && store.balance[i] === BALANCE.FALLEN ? rollOf(store.rolling[i]!, store.fallSide[i]!) : null)

/** The points of agent `i`, knocked down, as metres from its place in the axes of the world (`KNOCKOUT_BODY_POINTS`), into `out` (`DOWN_BODY_SIZE`). */
export const downBodyOf = (store: CrowdStore, i: number, bodies: DownBodies, out: Float64Array): void => {
  const way = rollingOf(store, i)
  const body = bodies[FALL_SIDES[way ? sideOfRoll(way) : store.fallSide[i]!] ?? 'back']
  // one that came down from a flight lies from the landing, one that rolls on from when its trunk is down
  const isDown = store.balance[i] === BALANCE.FALLEN && (way ? store.balanceTimer[i]! >= way.down : store.landed[i] !== 0)
  skeleton.bodyTrackAt(store.balance[i] === BALANCE.GETTING_UP ? body.rise : body.fall, isDown ? LATEST : store.balanceTimer[i]!, out)
  const yaw = way ? store.yaw[i]! + way.turn : store.renderYaw[i]!
  if (way || isOnHips(store, i)) {
    if (!way) skeleton.bodyTrackAt(body.fall, LATEST, lain)
    const from = way ? out : lain
    const [x, z] = [from[AT.pelvis]!, from[AT.pelvis + 2]!]
    for (let k = 0; k < DOWN_BODY_SIZE; k += 3) {
      out[k]! -= x
      out[k + 2]! -= z
    }
  }
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const scale = store.height[i] || 1
  for (let k = 0; k < DOWN_BODY_SIZE; k += 3) {
    const x = out[k]! * scale
    const z = out[k + 2]! * scale
    out[k] = c * x + s * z
    out[k + 1]! *= scale
    out[k + 2] = c * z - s * x
  }
}
/** Past every track (seconds). */
const LATEST = 1e6
const lain = new Float64Array(DOWN_BODY_SIZE)

/** The middle of the trunk in `points` (`downBodyOf`), into `out`: what is aimed at. */
export const downTrunkOf = (points: Float64Array, out: [number, number, number]): void => {
  for (let axis = 0; axis < 3; axis++) out[axis] = (points[AT.neck + axis]! + points[AT.pelvis + axis]!) / 2
}

/** A part of the body as a rounded rod: from a point to another, each a mix of two named points; its radius and its region (`Region`). */
type Part = { readonly from: readonly [number, number, number]; readonly to: readonly [number, number, number]; readonly radius: number; readonly region: Region }
const point = (id: keyof typeof AT, towards: keyof typeof AT = id, share = 0): readonly [number, number, number] => [AT[id], AT[towards], share]
const limb = (from: keyof typeof AT, to: keyof typeof AT, radius: number, region: Region): Part => ({ from: point(from), to: point(to), radius, region })
/** Radii of an adult (m). The trunk stops short of the neck by its own radius, so that the head is met as the head. */
const PARTS: readonly Part[] = [
  { from: point('neck', 'head', 0.5), to: point('head'), radius: 0.11, region: 0 },
  { from: point('pelvis'), to: point('pelvis', 'neck', 0.75), radius: 0.15, region: 1 },
  limb('shoulderL', 'shoulderR', 0.07, 1),
  limb('shoulderL', 'elbowL', 0.055, 2),
  limb('elbowL', 'wristL', 0.05, 2),
  limb('shoulderR', 'elbowR', 0.055, 3),
  limb('elbowR', 'wristR', 0.05, 3),
  limb('pelvis', 'kneeL', 0.085, 4),
  limb('kneeL', 'ankleL', 0.06, 4),
  limb('pelvis', 'kneeR', 0.085, 5),
  limb('kneeR', 'ankleR', 0.06, 5),
]
/** No part of a body knocked down is farther than this from its place, seen from above, per unit of `height` (m). */
export const DOWN_BODY_REACH = 1.7

/** How far along the ray (`o`, unit `d`) it meets the rod from `a` to `b` of radius `r`; Infinity when it does not. */
const rodAlong = (o: Float64Array, d: Float64Array, a: Float64Array, b: Float64Array, r: number): number => {
  const [bx, by, bz] = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!]
  const [ox, oy, oz] = [o[0]! - a[0]!, o[1]! - a[1]!, o[2]! - a[2]!]
  const long = bx * bx + by * by + bz * bz
  const bd = bx * d[0]! + by * d[1]! + bz * d[2]!
  const bo = bx * ox + by * oy + bz * oz
  const od = ox * d[0]! + oy * d[1]! + oz * d[2]!
  const oo = ox * ox + oy * oy + oz * oz
  const share = long > 0 ? Math.min(1, Math.max(0, bo / long)) : 0
  // it starts inside
  if (oo - 2 * share * bo + share * share * long <= r * r) return 0
  const across = long - bd * bd
  if (across > 1e-9) {
    const half = long * od - bo * bd
    const disc = half * half - across * (long * oo - bo * bo - r * r * long)
    if (disc < 0) return Infinity
    const t = (-half - Math.sqrt(disc)) / across
    const y = bo + t * bd
    if (y > 0 && y < long) return t >= 0 ? t : Infinity
  }
  // the rounded ends
  let nearest = Infinity
  for (const end of [0, 1]) {
    const x = ox - end * bx
    const y = oy - end * by
    const z = oz - end * bz
    const along = x * d[0]! + y * d[1]! + z * d[2]!
    const disc = along * along - (x * x + y * y + z * z - r * r)
    if (disc < 0) continue
    const t = -along - Math.sqrt(disc)
    if (t >= 0 && t < nearest) nearest = t
  }
  return nearest
}

const from = new Float64Array(3)
const to = new Float64Array(3)
/**
 * The first part of the body of `points` (`downBodyOf`; `height` its store's) the ray meets, from an origin given from the body's place: how far along it, and the region, into `hit`; false when it
 * meets none. `isGone`: the regions it has lost.
 */
export const rayMeetsDownBody = (points: Float64Array, height: number, origin: Float64Array, direction: Float64Array, hit: { distance: number; region: Region }, isGone?: (region: Region) => boolean): boolean => {
  hit.distance = Infinity
  for (const part of PARTS) {
    if (isGone?.(part.region)) continue
    for (let axis = 0; axis < 3; axis++) {
      from[axis] = points[part.from[0] + axis]! + (points[part.from[1] + axis]! - points[part.from[0] + axis]!) * part.from[2]
      to[axis] = points[part.to[0] + axis]! + (points[part.to[1] + axis]! - points[part.to[0] + axis]!) * part.to[2]
    }
    const distance = rodAlong(origin, direction, from, to, part.radius * height)
    if (distance >= hit.distance) continue
    hit.distance = distance
    hit.region = part.region
  }
  return hit.distance < Infinity
}

/** The three places on the floor a lying body covers: the base of its neck, its pelvis and its knees. */
export const LIE_PARTS = 3
export const LIE_PELVIS = 1
/** Where they are, metres from where it stood, in the frame it fell in (x, z each). */
export type Lie = readonly number[]
/** The lie of each side (`FALL_SIDES`): the end of its fall. */
export const liesOf = (bodies: DownBodies): readonly Lie[] =>
  FALL_SIDES.map((side) => {
    const points = new Float64Array(DOWN_BODY_SIZE)
    skeleton.bodyTrackAt(bodies[side].fall, LATEST, points)
    const mid = (axis: number): number => (points[AT.kneeL + axis]! + points[AT.kneeR + axis]!) / 2
    return [points[AT.neck]!, points[AT.neck + 2]!, points[AT.pelvis]!, points[AT.pelvis + 2]!, mid(0), mid(2)]
  })

/** How far apart the body lying is looked at for something in its place (m): under half a cell of the grid. */
const ROOM_PROBE = 0.2
/** Points (x, z each) all along the body as it lies on each side (`FALL_SIDES`), its crown included, in the frame it fell in: what `roomySideOf` asks the grid about. */
export const roomOf = (bodies: DownBodies): readonly Lie[] =>
  FALL_SIDES.map((side) => {
    const points = new Float64Array(DOWN_BODY_SIZE)
    skeleton.bodyTrackAt(bodies[side].fall, LATEST, points)
    const at = ([a, b, share]: Part['from'], axis: number): number => points[a + axis]! + (points[b + axis]! - points[a + axis]!) * share
    return PARTS.flatMap(({ from: start, to: end, radius, region }) => {
      const [x, z] = [at(start, 0), at(start, 2)]
      const [dx, dz] = [at(end, 0) - x, at(end, 2) - z]
      const long = Math.hypot(dx, dz)
      const whole = region === 0 && long > 0 ? 1 + radius / long : 1
      const count = Math.max(1, Math.ceil((long * whole) / ROOM_PROBE))
      return Array.from({ length: count + 1 }, (_, k) => [x + (dx * whole * k) / count, z + (dz * whole * k) / count]).flat()
    })
  })

const probe = { x: 0, z: 0 }
/** The sides a knockout throws a body to, added up: the third of them is what the other two leave of it. */
const KNOCKED_SIDES = FALL_SIDE.back + FALL_SIDE.left + FALL_SIDE.right
/**
 * The side (`FALL_SIDE`) a body that would go down to `side` at `(x, z)`, turned `yaw`, does go down to: that one when it can lie there, else one where it can, else the one with the least of the
 * body in something `blocked` (a wall, a car, a closed door). `odd` says which side a body with no room behind it looks at first; one with no room beside it falls back before it falls against its push.
 */
export const roomySideOf = (room: readonly Lie[], side: number, x: number, z: number, yaw: number, height: number, odd: boolean, blocked: (x: number, z: number) => boolean): number => {
  const other = side === FALL_SIDE.back ? (odd ? FALL_SIDE.left : FALL_SIDE.right) : FALL_SIDE.back
  let best = side
  let least = Infinity
  for (const candidate of [side, other, KNOCKED_SIDES - side - other]) {
    const points = room[candidate]!
    let inside = 0
    for (let k = 0; k < points.length; k += 2) {
      placed(x, z, yaw, points[k]! * height, points[k + 1]! * height, probe)
      if (blocked(probe.x, probe.z)) inside++
    }
    if (inside < least) {
      best = candidate
      least = inside
    }
    if (inside === 0) break
  }
  return best
}

type Place = { x: number; z: number }
/** `(x, z)` of a body in the frame it fell in, at `(atX, atZ)` turned `yaw`, as a place of the world, into `out`. */
const placed = (atX: number, atZ: number, yaw: number, x: number, z: number, out: Place): void => {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  out.x = atX + c * x + s * z
  out.z = atZ + c * z - s * x
}

/**
 * Where part `n` (`LIE_PARTS`) of agent `i`, knocked down, lies, into `out`. The whole time it is down, the fall and the rise included: while it falls the three parts are over one another, and
 * a heap of bodies is not three bodies high under one that is still coming down (how much of it is there yet: `lyingShareOf`, `corpseShareOf`).
 */
export const agentLiesAt = (store: CrowdStore, i: number, lies: readonly Lie[], n: number, out: Place): void => {
  const scale = store.height[i] || 1
  const way = rollingOf(store, i)
  if (way) return fromHips(lies[sideOfRoll(way)]!, n, store.x[i]!, store.z[i]!, store.yaw[i]! + way.turn, scale, out)
  const lie = (lies[store.fallSide[i]!] ?? lies[0])!
  if (isOnHips(store, i)) return fromHips(lie, n, store.x[i]!, store.z[i]!, store.renderYaw[i]!, scale, out)
  placed(store.x[i]!, store.z[i]!, store.renderYaw[i]!, lie[n * 2]! * scale, lie[n * 2 + 1]! * scale, out)
}
/** Part `n` of a body that lies as `lie` with its hips at `(x, z)`, into `out`. */
const fromHips = (lie: Lie, n: number, x: number, z: number, yaw: number, scale: number, out: Place): void =>
  placed(x, z, yaw, (lie[n * 2]! - lie[LIE_PELVIS * 2]!) * scale, (lie[n * 2 + 1]! - lie[LIE_PELVIS * 2 + 1]!) * scale, out)
/** `store.landed` of a body that lies with its hips over its place, as a roll or the way over a wall leaves it (1: it came down from a flight and its place is where it stood). */
export const ON_HIPS = 2
/** Whether agent `i` lies, or rises, with its hips over its place (`ON_HIPS`). */
const isOnHips = (store: CrowdStore, i: number): boolean => store.landed[i] === ON_HIPS && isKnockedDown(store, i)
/** Where agent `i` stood for its fall to leave it as it lies, into `out`: its place, but for one that lies about its hips (`ON_HIPS`). It is where its fall and its rise are drawn from. */
export const stoodPlaceOf = (store: CrowdStore, i: number, lies: readonly Lie[], out: Place): void => {
  if (!isOnHips(store, i)) {
    out.x = store.x[i]!
    out.z = store.z[i]!
    return
  }
  const lie = (lies[store.fallSide[i]!] ?? lies[0])!
  const scale = store.height[i] || 1
  placed(store.x[i]!, store.z[i]!, store.renderYaw[i]!, -lie[LIE_PELVIS * 2]! * scale, -lie[LIE_PELVIS * 2 + 1]! * scale, out)
}

const falling = new Float64Array(DOWN_BODY_SIZE)
const pelvisAt = (body: skeleton.KnockoutBody, seconds: number): number => {
  skeleton.bodyTrackAt(body.fall, seconds, falling)
  return falling[AT.pelvis + 1]!
}
/** A fall as the heap reads it: the pelvis' height as it starts and as the body lies (m), and the second it is first down there. */
export type Descent = { readonly standing: number; readonly lying: number; readonly down: number }
/** The descent of each side (`FALL_SIDES`). */
export const descentsOf = (bodies: DownBodies): readonly Descent[] =>
  FALL_SIDES.map((side) => {
    const body = bodies[side]
    const lying = pelvisAt(body, LATEST)
    // from there on the body only settles on the floor
    const down = body.fall.find(([seconds]) => pelvisAt(body, seconds!) <= lying + LANDED)![0]!
    return { standing: pelvisAt(body, 0), lying, down }
  })
/** The pelvis is on the floor within this of where it comes to lie (m). */
const LANDED = 0.02
/** How much of its way to the floor (0 to 1) the pelvis has come down `seconds` into the fall to `side`. */
const descentShareAt = (side: number, seconds: number, bodies: DownBodies, descents: readonly Descent[]): number => {
  const { standing, lying, down } = (descents[side] ?? descents[0])!
  return seconds >= down ? 1 : Math.min(1, Math.max(0, (standing - pelvisAt(bodies[FALL_SIDES[side] ?? 'back'], seconds)) / (standing - lying)))
}
/** How much of its thickness agent `i`, knocked down, lies with (0 to 1): what its pelvis has come down of its way to the floor. All of it once it is down, until it is on its feet again. */
export const lyingShareOf = (store: CrowdStore, i: number, bodies: DownBodies, descents: readonly Descent[]): number =>
  store.rolling[i] && store.balance[i] === BALANCE.FALLEN
    ? Math.min(1, store.balanceTimer[i]! / rollOf(store.rolling[i]!, store.fallSide[i]!).down)
    : store.balance[i] !== BALANCE.FALLEN || store.landed[i]
      ? 1
      : descentShareAt(store.fallSide[i]!, store.balanceTimer[i]!, bodies, descents)
/**
 * The same of a corpse that died `age` seconds ago (fixed steps): on its feet it falls from there, on its way down it goes on with the fall it was in. One that landed, was getting up, was moved by
 * the host's engine or was not an agent lies whole.
 */
export const corpseShareOf = (data: Corpse, age: number, bodies: DownBodies, descents: readonly Descent[]): number => {
  if (data.isMoved) return 1
  if (data.roll) return Math.min(1, (data.roll.from + age) / rollOf(data.roll.rolling, data.roll.side).down)
  if (data.balance === BALANCE.STANDING || data.balance === BALANCE.STAGGERING) return descentShareAt(corpseSideOf(data), age, bodies, descents)
  if (data.balance === BALANCE.FALLEN) return descentShareAt(corpseSideOf(data), (data.balanceSeconds ?? 0) + age, bodies, descents)
  return 1
}

/** Spacing of the parts of a body the host's engine laid (`Corpse.isMoved`), along its yaw (m). */
const MOVED_SPACING = 0.5
const risen = new Float64Array(DOWN_BODY_SIZE)
/** Where part `n` (`LIE_PARTS`) of the body of a corpse lies, into `out`. */
export const corpseLiesAt = (data: Corpse, bodies: DownBodies, lies: readonly Lie[], n: number, out: Place): void => {
  if (data.isMoved) return placed(data.x, data.z, data.yaw, 0, (1 - n) * MOVED_SPACING, out)
  const side = corpseSideOf(data)
  const lie = (lies[side] ?? lies[0])!
  if (data.roll) return fromHips(lie, n, data.x, data.z, data.yaw, data.height || 1, out)
  let x = lie[n * 2]!
  let z = lie[n * 2 + 1]!
  if (data.balance === BALANCE.GETTING_UP) {
    // it went limp where its rise had it
    skeleton.bodyTrackAt(bodies[FALL_SIDES[side] ?? 'back'].rise, data.balanceSeconds ?? 0, risen)
    x += risen[AT.pelvis]! - lie[LIE_PELVIS * 2]!
    z += risen[AT.pelvis + 2]! - lie[LIE_PELVIS * 2 + 1]!
  }
  const scale = data.height || 1
  placed(data.x, data.z, data.yaw, x * scale, z * scale, out)
}

/** The side a corpse lies on (`FALL_SIDE`): the ledger's, or for a body that was not an agent the one its motion and its seed throw it to. */
export const corpseSideOf = (data: Corpse): number => data.side ?? fallSideOf(data.vx ?? 0, data.vz ?? 0, data.yaw, corpseIdentityOf(data))
/** Whose body a corpse is, for its own draws: the agent's identity, or one made from its seed (a body that was not an agent). */
export const corpseIdentityOf = (data: Corpse): number => data.identity ?? Math.floor(data.seed * 0x19999999) >>> 0
