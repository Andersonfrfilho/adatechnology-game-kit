import { ASSISTED_BLEND_IN, ASSISTED_BLEND_OUT, assistedPhaseOf } from './assisted'

/**
 * The rules of the play mode of the mannequin area, as plain numbers (no drawing): which body the player faces, where the other body of an interaction stands for the player's
 * placement, and where in its time an action pressed is (the other body stepping to its place, both settling in, playing, settling back, or cut short by the player moving).
 */

/** A body on the floor: its feet (x, z) and the yaw of its `root` (three.js `rotation.y`; a body's front is +z). */
export type FloorPlace = { readonly x: number; readonly z: number; readonly yaw: number }

/** The player offers an action to the body nearest within this distance (metres, feet to feet) ... */
export const FACING_DISTANCE = 2
/** ... and within this angle of where the player looks (radians). */
export const FACING_ANGLE = Math.PI / 4

/**
 * The body the player faces: the nearest within `FACING_DISTANCE` of the feet and within `FACING_ANGLE` of the view's yaw (the room's: 0 looks down -z), or -1 with none.
 */
export const facingIndexOf = (player: { readonly x: number; readonly z: number; readonly yaw: number }, bodies: readonly { readonly x: number; readonly z: number }[], distance = FACING_DISTANCE, angle = FACING_ANGLE): number => {
  const ahead = { x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) }
  let best = -1
  let bestDistance = distance
  bodies.forEach((body, i) => {
    const dx = body.x - player.x
    const dz = body.z - player.z
    const d = Math.hypot(dx, dz)
    if (d > bestDistance || d < 1e-6) return
    if (Math.acos(Math.max(-1, Math.min(1, (dx * ahead.x + dz * ahead.z) / d))) > angle) return
    best = i
    bestDistance = d
  })
  return best
}

/** Turns (x, z) about the vertical axis by `yaw` (three.js: `rotation.y`). */
const turned = (x: number, z: number, yaw: number): { x: number; z: number } => ({ x: x * Math.cos(yaw) + z * Math.sin(yaw), z: -x * Math.sin(yaw) + z * Math.cos(yaw) })

/**
 * Where the other body of a staged interaction stands in the world: the staging places both bodies in its own frame (`StagedInteraction.participants[role].placement`), and the
 * player's body stays where it is, so that frame is the one that puts the player's placement on the player's feet and yaw; the other placement read in it.
 */
export const otherPlaceOf = (player: FloorPlace, own: FloorPlace, other: FloorPlace): FloorPlace => {
  const yaw = player.yaw - own.yaw
  const ownAt = turned(own.x, own.z, yaw)
  const otherAt = turned(other.x, other.z, yaw)
  return { x: player.x - ownAt.x + otherAt.x, z: player.z - ownAt.z + otherAt.z, yaw: yaw + other.yaw }
}

/** The shortest turn from `from` to `to`, radians in (-pi, pi]. */
export const yawDelta = (from: number, to: number): number => {
  const d = (((to - from) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI
  return d === -Math.PI ? Math.PI : d
}

/** How fast the other body steps to its place (m/s, a calm walk) and turns (rad/s). */
export const STEP_SPEED = 0.9
export const TURN_SPEED = 3.5
/** The player moving more than this (metres from where the action began) cuts the action short. */
export const CANCEL_DISTANCE = 0.12

/** One step of a body going to `target`: at most `STEP_SPEED * dt` along the floor and `TURN_SPEED * dt` of turn; answers the place reached and whether it is there. */
export const stepToward = (from: FloorPlace, target: FloorPlace, dt: number): { readonly place: FloorPlace; readonly arrived: boolean; readonly moved: number } => {
  const dx = target.x - from.x
  const dz = target.z - from.z
  const d = Math.hypot(dx, dz)
  const step = Math.min(d, STEP_SPEED * dt)
  const turn = yawDelta(from.yaw, target.yaw)
  const spin = Math.sign(turn) * Math.min(Math.abs(turn), TURN_SPEED * dt)
  const place = { x: d > 0 ? from.x + (dx / d) * step : from.x, z: d > 0 ? from.z + (dz / d) * step : from.z, yaw: from.yaw + spin }
  return { place, arrived: d - step < 1e-3 && Math.abs(turn - spin) < 1e-3, moved: step }
}

/** An action pressed, on the play mode's clock: when the other body got to its place (null while it steps there) and when the player cut it short (null while not). */
export type PlayTimeline = { arrivedAt: number | null; cancelledAt: number | null; weightAtCancel: number; localAtCancel: number }
export type PlayPhase = { readonly phase: 'approach' | 'in' | 'play' | 'out' | 'done'; readonly weight: number; readonly local: number }

export const newTimeline = (): PlayTimeline => ({ arrivedAt: null, cancelledAt: null, weightAtCancel: 0, localAtCancel: 0 })

const smoothstep = (x: number): number => x * x * (3 - 2 * x)

/**
 * Where an action is at `now`: stepping to the place (the bodies in their own poses), then the assisted mode's timeline (settle in, play, settle back), or, once cut short, settling
 * back from the pose it had then (its clock held) over the settle-back time.
 */
export const playPhaseOf = (timeline: PlayTimeline, now: number, duration: number): PlayPhase => {
  if (timeline.cancelledAt !== null) {
    const u = Math.min(1, Math.max(0, (now - timeline.cancelledAt) / ASSISTED_BLEND_OUT))
    return u >= 1 ? { phase: 'done', weight: 0, local: timeline.localAtCancel } : { phase: 'out', weight: timeline.weightAtCancel * (1 - smoothstep(u)), local: timeline.localAtCancel }
  }
  if (timeline.arrivedAt === null) return { phase: 'approach', weight: 0, local: 0 }
  const at = assistedPhaseOf(now - timeline.arrivedAt, duration)
  return at.phase === 'idle' ? { phase: 'done', weight: 0, local: duration } : { phase: at.phase, weight: at.weight, local: at.local }
}

/** Cuts an action short at `now` (no-op once it is cut or over): it settles back from where it is. */
export const cancelTimeline = (timeline: PlayTimeline, now: number, duration: number): void => {
  if (timeline.cancelledAt !== null) return
  const at = playPhaseOf(timeline, now, duration)
  timeline.weightAtCancel = at.weight
  timeline.localAtCancel = at.local
  timeline.cancelledAt = now
}

/** The whole length of an action once the other body is in place, seconds. */
export const actionLength = (duration: number): number => ASSISTED_BLEND_IN + duration + ASSISTED_BLEND_OUT
