import { skeleton as pure } from '@adatechnology/game-characters'

import type { FloorPlace } from './mannequin-play-logic'

/**
 * The hop back of the play mode (owner, 2026-12-23: "quando ficar muito próximo nas lutas a pessoa ou agarra ou dá um pulo para trás e continua"): a fighter with the other right against it hops
 * out to its range and goes on fighting. The choice and the pose are the SDK's (`closeActionOf`, `createBackHop`); this measures the floor free behind the body and lays the hop on the pose the
 * body had. No grab yet (no clip for it): `canGrab` is false.
 */

/** Two places this near are a body in the way (the play mode's own separation). */
const BODY_WAY = 0.5
/** The floor behind is looked at from this far down to nothing, in these steps (metres): the longest hop and what is left free behind it. */
const ROOM_FAR = pure.CLOSE_QUARTERS.longest + pure.CLOSE_QUARTERS.behind
const ROOM_STEP = 0.1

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

/** How far the body hops now, metres (0: it does not). `room` is only asked when the body would hop with the floor free. */
export const hopBackOf = (params: {
  readonly state: pure.CloseState
  readonly distance: number
  readonly tiredness: number
  readonly temperament: pure.CloseTemperament
  readonly busy: boolean
  readonly skeleton: pure.Skeleton
  readonly room: () => number
}): number => {
  const { skeleton, room, ...rest } = params
  if (rest.busy || !rest.state.close) return 0
  const input = { ...rest, roll: 0, canGrab: false, longest: pure.backHopLongestOf(skeleton.measures) }
  if (pure.closeActionOf({ ...input, room: Infinity }).kind !== 'hop') return 0
  const action = pure.closeActionOf({ ...input, room: room() })
  return action.kind === 'hop' ? action.distance : 0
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
  /** Lays the hop over the pose the body would stand in: the pelvis and the legs are the hop's, the rest takes what the hop moves it by. Draw it with `stand` false while `active`. */
  lay(pose: Float64Array): void
  cancel(): void
}

export const createFighterHop = (skeleton: pure.Skeleton, legs: Uint8Array): FighterHop => {
  const held = pure.createPose(skeleton)
  const now = pure.createPose(skeleton)
  let hop: pure.BackHop | null = null
  let start: FloorPlace = { x: 0, z: 0, yaw: 0 }
  let t = 0
  const backAt = (at: number): number => hop?.placeAt(at) ?? 0
  return {
    get active() {
      return hop !== null && t < hop.plan.times.end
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
    },
    step(dt) {
      t += dt
      const back = backAt(t)
      return { x: start.x - Math.sin(start.yaw) * back, z: start.z - Math.cos(start.yaw) * back, yaw: start.yaw }
    },
    lay(pose) {
      if (!hop || t >= hop.plan.times.end) return
      hop.poseAt(t, now)
      for (let k = 0; k < pose.length; k++) pose[k] = legs[k] ? now[k]! : pose[k]! + now[k]! - held[k]!
    },
    cancel() {
      hop = null
    },
  }
}
