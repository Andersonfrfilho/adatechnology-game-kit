import { skeleton as pure } from '@adatechnology/game-characters'

import type { FloorPlace } from '../avatar/mannequin-play-logic'

/**
 * The hop back of the play mode (owner, 2026-12-23: "quando ficar muito próximo nas lutas a pessoa ou agarra ou dá um pulo para trás e continua"): a fighter with the other right against it hops
 * out to its range and goes on fighting. The choice and the pose are the SDK's (`closeActionOf`, `createBackHop`); this measures the floor free behind the body and lays the hop on the pose the
 * body had. The grab is `mannequin-clinch.ts`'s: the caller says whether there is one to play (`canGrab`).
 *
 * A hop cut short by anything else (`drop`: a fall, a stumble, a bout, a staged action) does not put the body on the floor in one frame: it comes down from the height it was drawn at, by gravity,
 * it keeps a little of its way back over `DROP_SECONDS`, and its bent legs go to what the body does next no faster than the hop itself gets back up from its landing (`LEGS_SECONDS`).
 * A hop that comes to its end hands its legs over the same way: it ends on the legs it began on (a step's, maybe), and the body may stand on others by then.
 */

/** Two places this near are a body in the way (the play mode's own separation). */
export const BODY_WAY = 0.5
/** The floor behind is looked at from this far down to nothing, in these steps (metres): the longest hop and what is left free behind it. */
const ROOM_FAR = pure.CLOSE_QUARTERS.longest + pure.CLOSE_QUARTERS.behind
const ROOM_STEP = 0.1
/** How long a dropped hop still makes its way back, seconds (the height left is at most a few centimetres: free fall takes less). */
const DROP_SECONDS = 0.14
/** How long its legs take to what the body does next, seconds: the hop's own way up from the lowest of its landing. */
const LEGS_SECONDS = pure.BACK_HOP.recover
/** The half span the speeds of the hop are read over, seconds. */
const SPEED_SPAN = 0.001

export type RoomLets = (from: readonly [number, number], to: readonly [number, number]) => boolean

/** Free floor behind a body at `place`, metres: to a wall (`lets`: a straight way the room allows) or to where it would be `BODY_WAY` from another body. */
export const freeBehindOf = (params: { readonly place: FloorPlace; readonly bodies: readonly FloorPlace[]; readonly lets: RoomLets }): number => {
  const { place, bodies, lets } = params
  const bx = -Math.sin(place.yaw)
  const bz = -Math.cos(place.yaw)
  let free = ROOM_FAR
  for (const body of bodies) {
    const dx = body.x - place.x
    const dz = body.z - place.z
    const along = dx * bx + dz * bz
    const aside = Math.abs(dx * bz - dz * bx)
    if (along > 0 && aside < BODY_WAY) free = Math.min(free, along - Math.sqrt(BODY_WAY * BODY_WAY - aside * aside))
  }
  const from = [place.x, place.z] as const
  while (free > 0 && !lets(from, [place.x + bx * free, place.z + bz * free])) free -= ROOM_STEP
  return Math.max(0, free)
}

const NO_ACTION: pure.CloseAction = Object.freeze({ kind: 'none' })
/** What the body does now: hops, or grabs the other when it may (`canGrab`; `roll` its luck, asked for only then). `room` is only asked when the body would do something. */
export const closeMoveOf = (params: {
  readonly state: pure.CloseState
  readonly distance: number
  readonly tiredness: number
  readonly temperament: pure.CloseTemperament
  readonly busy: boolean
  readonly skeleton: pure.Skeleton
  readonly room: () => number
  readonly canGrab?: () => boolean
  readonly roll?: () => number
}): pure.CloseAction => {
  const { skeleton, room, canGrab: asked, roll, ...rest } = params
  if (rest.busy || !rest.state.close || rest.state.seconds < pure.CLOSE_QUARTERS.dwell || rest.state.since < pure.CLOSE_QUARTERS.cooldown) return NO_ACTION
  const canGrab = asked?.() ?? false
  const input = { ...rest, roll: canGrab ? (roll?.() ?? 0) : 0, canGrab, longest: pure.backHopLongestOf(skeleton.measures) }
  const free = pure.closeActionOf({ ...input, room: Infinity })
  return free.kind === 'hop' ? pure.closeActionOf({ ...input, room: room() }) : free
}

export type FighterHop = {
  readonly active: boolean
  /** How far back of where it began the body is now, and how long the whole hop lasts (seconds). */
  backAt(t: number): number
  readonly seconds: number
  /** Begins a hop of `distance` metres from the pose the body shows (`guard`), standing at `place`. */
  begin(guard: Float64Array, place: FloorPlace, distance: number): void
  /** `dt` seconds on: where the body stands now. */
  step(dt: number): FloorPlace
  /** Lays the hop over the pose the body would stand in: the pelvis and the legs are the hop's, the rest takes what the hop moves it by. Its height is `settle`'s. */
  lay(pose: Float64Array): void
  /** The pose the body was drawn in this frame: what a `drop` starts from. */
  keep(shown: Float64Array): void
  /** Something else takes the body in the middle of the hop (a fall, a stumble, a bout, a staged action): the hop ends and hands over from the last kept pose. Nothing when not `active`. */
  drop(): void
  /** `dt` seconds on since a `drop`: the way over the floor the body still makes this frame (world, metres), else null. */
  drift(dt: number): { readonly x: number; readonly z: number } | null
  /** Takes a dropped body's legs and root over the floor from where the hop had them to the pose it is to be in: the one it stands in, or its fall's (whose clip begins on straight legs). */
  blend(pose: Float64Array): void
  /**
   * Raises a body drawn on the floor (standing or falling) by the height the hop has it at, or a dropped one still has to come down: the layers over the hop (a blow taken) may bend its legs, and
   * its feet still leave the floor and land when the hop's do. `fallen`: the pose of a falling body its clip placed on the floor by the feet; with the
   * legs still the hop's that place is not the one it had, so it goes over to it as the legs do.
   */
  settle(posed: pure.PosedSkeleton, fallen?: Float64Array): void
  /** The hop is over with nothing handed on (the body is drawn by something else from here). */
  cancel(): void
}

type Drop = { t: number; readonly height: number; readonly fall: number; readonly speed: number }

export const createFighterHop = (skeleton: pure.Skeleton, legs: Uint8Array): FighterHop => {
  const held = pure.createPose(skeleton)
  const now = pure.createPose(skeleton)
  const last = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const pelvis = skeleton.index.get('pelvis')! * 3
  let lastT = 0
  /** How far off the floor the hop has the feet, metres. */
  let clear = 0
  let dropped: Drop | null = null
  let hop: pure.BackHop | null = null
  let start: FloorPlace = { x: 0, z: 0, yaw: 0 }
  let t = 0
  const backAt = (at: number): number => hop?.placeAt(at) ?? 0
  const active = (): boolean => hop !== null && t < hop.plan.times.end
  const pelvisOf = (pose: Float64Array, stand: boolean): number => {
    pure.poseSkeleton(skeleton, pose, posed, stand)
    return posed.position[pelvis + 1]!
  }
  const heightOf = (drop: Drop): number => Math.max(0, drop.height + drop.fall * drop.t - (pure.GRAVITY * drop.t * drop.t) / 2)
  /** How much of the hop's legs a dropped body still has: all of them at first, none after `LEGS_SECONDS`. */
  const leftOf = (drop: Drop): number => {
    const u = Math.min(1, drop.t / LEGS_SECONDS)
    return 1 - u * u * (3 - 2 * u)
  }
  /** The way made since the drop: its speed back fades evenly to nothing. */
  const travelledOf = (drop: Drop): number => {
    const u = Math.min(drop.t, DROP_SECONDS)
    return drop.speed * (u - (u * u) / (2 * DROP_SECONDS))
  }
  return {
    get active() {
      return active()
    },
    get seconds() {
      return hop?.plan.times.end ?? 0
    },
    backAt,
    begin(guard, place, distance) {
      hop = pure.createBackHop({ skeleton, guard, distance })
      start = place
      t = 0
      hop.poseAt(0, held)
      last.set(guard)
      lastT = 0
      clear = 0
      dropped = null
    },
    step(dt) {
      const wasActive = active()
      t += dt
      if (wasActive && !active()) dropped = { t: 0, height: 0, fall: 0, speed: 0 }
      const back = backAt(t)
      return { x: start.x - Math.sin(start.yaw) * back, z: start.z - Math.cos(start.yaw) * back, yaw: start.yaw }
    },
    lay(pose) {
      if (!hop || t >= hop.plan.times.end) return
      hop.poseAt(t, now)
      clear = Math.max(0, pelvisOf(now, false) - pelvisOf(now, true))
      for (let k = 0; k < pose.length; k++) pose[k] = legs[k] ? now[k]! : pose[k]! + now[k]! - held[k]!
    },
    keep(shown) {
      if (!active()) return
      last.set(shown)
      lastT = t
    },
    drop() {
      if (!hop || !active()) return
      const { plan } = hop
      const rise = (pure.backHopMassAt(plan, lastT + SPEED_SPAN).up - pure.backHopMassAt(plan, lastT - SPEED_SPAN).up) / (2 * SPEED_SPAN)
      const back = (backAt(lastT + SPEED_SPAN) - backAt(lastT - SPEED_SPAN)) / (2 * SPEED_SPAN)
      // no farther than the hop was going: that way was found free
      const speed = Math.max(0, Math.min(back, (2 * (plan.distance - backAt(t))) / DROP_SECONDS))
      dropped = { t: 0, height: clear, fall: Math.min(0, rise), speed }
      hop = null
    },
    drift(dt) {
      if (!dropped) return null
      const before = travelledOf(dropped)
      dropped.t += dt
      const way = travelledOf(dropped) - before
      if (dropped.t >= LEGS_SECONDS && heightOf(dropped) === 0) dropped = null
      return { x: -Math.sin(start.yaw) * way, z: -Math.cos(start.yaw) * way }
    },
    blend(pose) {
      if (!dropped) return
      const w = leftOf(dropped)
      for (let k = 0; k < pose.length; k++) if (legs[k]) pose[k] = pose[k]! + (last[k]! - pose[k]!) * w
    },
    settle(out, fallen) {
      if (!dropped && !active()) return
      const w = dropped && fallen ? leftOf(dropped) : 0
      const over = (axis: 0 | 2): number => (fallen ? (skeleton.reference[pelvis + axis]! + fallen[axis]! - out.position[pelvis + axis]!) * w : 0)
      const way = [over(0), dropped ? heightOf(dropped) : clear, over(2)] as const
      if (way.every((metres) => metres === 0)) return
      for (let k = 0; k < out.position.length; k++) {
        out.position[k] = out.position[k]! + way[k % 3]!
        out.end[k] = out.end[k]! + way[k % 3]!
      }
    },
    cancel() {
      hop = null
      dropped = null
    },
  }
}
