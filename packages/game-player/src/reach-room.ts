/**
 * Room for the body of a reach (owner, 2026-12-08: an arrow at the foot of a wall, and the squat took the head and the chest into the wall): the body leans over its knees as it
 * squats, so a point the hand gets to from where the reach stands it may still leave no room for the head. Every posture the reach passes through, from standing to its deepest
 * squat, is held clear of what is solid in the world (balls for the hips, the chest, the shoulders and the head along the leaning trunk, `BODY_SQUAT`); where the plain stand
 * does not leave room the body takes another one round the point (side-on to the wall, the working arm toward it, or a little farther out to the side), and with none the hand
 * does not go and the player is told why.
 */
import { BODY_SQUAT, squatHipDrop, squatShoulder } from '@adatechnology/game-contracts'

import type { Vec3Tuple } from './hand-math'

/** What the room tells a reach about itself: whether a ball there meets something solid (a wall, a fixed piece, a car), never the body that reaches. */
export interface ReachRoom {
  solidAt(at: Vec3Tuple, radius: number): boolean
}

/** Where the body stands for a reach and which way it faces (the room's yaw: facing (-sin, -cos)). */
export interface ReachStand {
  readonly x: number
  readonly z: number
  readonly yaw: number
  /** The squat this stand asks for when it is not the plan's (a stand farther from the point, the body squatting deeper to reach it). */
  readonly crouch?: number
}

/**
 * The balls of the body along the trunk, from the hips' pivot: how far up the trunk (metres of the reference body) and how wide. The last is the head over the shoulders, wide
 * enough for the neck bent down too (the eyes on the hand at work bow the head and the trunk a little more, `gaze-nod` of game-characters-three).
 */
const BODY_BALLS: readonly (readonly [number, number])[] = [
  [0, 0.13],
  [0.28, 0.15],
  [BODY_SQUAT.shoulderAboveHip, 0.14],
  [BODY_SQUAT.shoulderAboveHip + 0.3, 0.25],
]
/** The postures checked on the way down, as shares of the plan's squat. */
const ON_THE_WAY = [0.35, 0.7, 1] as const
/** The turns tried round the point, and how much farther out to the working side the point may be than straight ahead of the shoulder (m). */
const TURNS = 16
const SIDES = [0, 0.1, 0.2] as const
/** How much farther from the point than the plain stand the body may stand when something solid is in the way (a book inside a case: the body kneels at its front, the arm goes in). */
const BACKS = [0, 0.1, 0.2, 0.3] as const
/** How much a turn weighs against a step when the stands that leave room are compared (metres per radian). */
const TURN_COST = 0.3

const ball: [number, number, number] = [0, 0, 0]
const move: [number, number] = [0, 0]

/** The body at `stand`, squatted `crouch` deep, with its hips' pivot `hipY` high standing: clear of the room. */
export function bodyClear(room: ReachRoom, stand: ReachStand, hipY: number, crouch: number): boolean {
  const lean = BODY_SQUAT.lean * crouch
  const fx = -Math.sin(stand.yaw)
  const fz = -Math.cos(stand.yaw)
  const y = hipY - squatHipDrop(crouch)
  for (const [along, radius] of BODY_BALLS) {
    ball[0] = stand.x + fx * Math.sin(lean) * along
    ball[1] = y + Math.cos(lean) * along
    ball[2] = stand.z + fz * Math.sin(lean) * along
    if (room.solidAt(ball, radius)) return false
  }
  return true
}

export interface StandQuery {
  readonly room: ReachRoom
  /** The point the hand goes to. */
  readonly at: Vec3Tuple
  /** The working shoulder standing, world space, and where the body's middle stands and faces now. */
  readonly shoulder: Vec3Tuple
  readonly from: ReachStand
  /** How far before the standing shoulder the point is once there, and how deep the body squats for it. */
  readonly standOff: number
  readonly crouch: number
  /** The longest the arm is, shoulder to palm. */
  readonly arm: number
  /** How deep the body squats for the point once `standOff` before the standing shoulder (`squatFor`): for the stands farther out. Without it only the plain distance is tried. */
  crouchFor?(standOff: number): number
}

const clearAll = (q: StandQuery, stand: ReachStand, hipY: number, crouch: number): boolean => ON_THE_WAY.every((share) => bodyClear(q.room, stand, hipY, crouch * share))

/**
 * Where the body stands for the reach: null when the plain stand (straight at the point, the point `standOff` before the working shoulder) leaves room all the way down, else
 * the nearest other stand that does and from which the arm still gets there, or 'none'.
 */
export function standWithRoom(q: StandQuery): ReachStand | null | 'none' {
  const { at, shoulder, from } = q
  const hipY = shoulder[1] - BODY_SQUAT.shoulderAboveHip
  // the working shoulder in the body's own frame: to the side (right +) and ahead of its middle
  const ox = shoulder[0] - from.x
  const oz = shoulder[2] - from.z
  const side = ox * Math.cos(from.yaw) - oz * Math.sin(from.yaw)
  const ahead = -ox * Math.sin(from.yaw) - oz * Math.cos(from.yaw)
  const outward = side >= 0 ? 1 : -1
  const standFor = (yaw: number, out: number, standOff: number): ReachStand => {
    const fx = -Math.sin(yaw)
    const fz = -Math.cos(yaw)
    const lateral = side + outward * out
    return { x: at[0] - fx * (standOff + ahead) - Math.cos(yaw) * lateral, z: at[2] - fz * (standOff + ahead) + Math.sin(yaw) * lateral, yaw }
  }
  const straight = Math.atan2(-(at[0] - shoulder[0]), -(at[2] - shoulder[2]))
  if (clearAll(q, standFor(straight, 0, q.standOff), hipY, q.crouch)) return null
  let best: ReachStand | null = null
  let bestCost = Infinity
  for (const back of q.crouchFor ? BACKS : BACKS.slice(0, 1)) {
    const standOff = q.standOff + back
    const crouch = back === 0 ? q.crouch : (q.crouchFor?.(standOff) ?? q.crouch)
    const [down, forward] = squatShoulder(crouch, move)
    const below = at[1] - (shoulder[1] - down)
    // the arm gets to the point from the shoulder squatted, with it that much farther out to the side, no worse than from the plain stand (the deepest squat may leave the floor a stretch away)
    const reach = Math.max(q.arm, Math.hypot(q.standOff - forward, below)) + 0.02
    for (const out of SIDES) {
      if (Math.hypot(standOff - forward, out, below) > reach) continue
      for (let k = 0; k < TURNS; k++) {
        const yaw = straight + (k * 2 * Math.PI) / TURNS
        const stand = standFor(yaw, out, standOff)
        const turn = Math.abs(Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw)))
        const cost = Math.hypot(stand.x - from.x, stand.z - from.z) + TURN_COST * turn + back
        if (cost >= bestCost || !clearAll(q, stand, hipY, crouch)) continue
        best = back === 0 ? stand : { ...stand, crouch }
        bestCost = cost
      }
    }
  }
  return best ?? 'none'
}
