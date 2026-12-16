/**
 * The arms the chain's tests lay, chest-local (x right, y up, -z forward): the limits are the body's own (`ARM_JOINT_LIMITS` and `ARM_REACH` of game-characters-three: wrist
 * flexion 80°, extension 70°, ulnar 30°, radial 20°, elbow 150°, the elbow's least bend 0.12 rad, swivel 1.5 rad, forearm twist 1.6 rad), the turn rate the blow's guard reads
 * (twice 1000°/s: the strike's own swing). The hand's axes: x runs on from the forearm to the knuckles, y the back of the hand, z = x × y (the little finger's side of the right
 * hand, the thumb's of the left).
 */
import type { Vec3 } from '@adatechnology/game-contracts'

import type { ArmChainSpec } from '../../src'

const DEGREE = Math.PI / 180
export const ARM_TURN_RATE = 1000 * DEGREE
export const FRAME = 1 / 60

const base = {
  upper: 0.3,
  fore: 0.28,
  bendMin: 0.12,
  bendMax: 150 * DEGREE,
  swivel: 1.5,
  twist: 1.6,
  rate: 2 * ARM_TURN_RATE,
  swivelCost: 0.001,
} as const

export const RIGHT_SHOULDER: Vec3 = [0.17, 0, 0]
export const LEFT_SHOULDER: Vec3 = [-0.17, 0, 0]

export const RIGHT_ARM: ArmChainSpec = {
  ...base,
  swing: { towardY: 70 * DEGREE, awayY: 80 * DEGREE, towardZ: 30 * DEGREE, awayZ: 20 * DEGREE },
  reference: [0.6, 0, -0.8],
  pole: [0.35, -1, 0.3],
  hinge: 1,
}

/** The right arm mirrored across the body's middle (x): the hand's z turns to the thumb, so the swing's z limits swap and the back of the hand lies along the hinge. */
export const LEFT_ARM: ArmChainSpec = {
  ...base,
  swing: { towardY: 70 * DEGREE, awayY: 80 * DEGREE, towardZ: 20 * DEGREE, awayZ: 30 * DEGREE },
  reference: [-0.6, 0, -0.8],
  pole: [-0.35, -1, 0.3],
  hinge: -1,
}

/** A seeded generator (the same numbers on every run). */
export const seeded = (seed: number): (() => number) => {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

type V = [number, number, number]
const sub = (a: ArrayLike<number>, b: ArrayLike<number>): V => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!]
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V): V => {
  const length = Math.hypot(...a)
  return [a[0] / length, a[1] / length, a[2] / length]
}
const along = (a: V, k: number, b: V): V => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]]

const axesOf = (q: ArrayLike<number>, at: number): [V, V, V] => {
  const [x, y, z, w] = [q[at]!, q[at + 1]!, q[at + 2]!, q[at + 3]!]
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
    [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
    [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
  ]
}

/** The forearm's turn about its own axis and the elbow's hinge off the shoulder-to-wrist line, read off a drawn pose. */
export const turnsOf = (shoulder: Readonly<Vec3> | V, pose: Float64Array): { twist: number; line: V; hinge: V } => {
  const elbow: V = [pose[0]!, pose[1]!, pose[2]!]
  const wrist: V = [pose[3]!, pose[4]!, pose[5]!]
  const upper = unit(sub(elbow, shoulder))
  const fore = unit(sub(wrist, elbow))
  const hinge = unit(cross(upper, fore))
  const back = cross(fore, hinge)
  const [hx, hy, hz] = axesOf(pose, 6)
  // the hand's swing–twist about the forearm, in the forearm's axes (fore, hinge, back)
  const twist = 2 * Math.atan2(dot(back, hy) - dot(hinge, hz), 1 + dot(fore, hx) + dot(hinge, hy) + dot(back, hz))
  const line = unit(sub(wrist, shoulder))
  return { twist, line, hinge: unit(along(hinge, -dot(hinge, line), line)) }
}

/** How far the elbow went round the line between two frames: the earlier hinge carried onto the later line by the least turn, then measured about it. */
export const swivelBetween = (before: { line: V; hinge: V }, now: { line: V; hinge: V }): number => {
  const axis = cross(before.line, now.line)
  const c = dot(before.line, now.line)
  const carried = along(along(along([0, 0, 0], c, before.hinge), 1, cross(axis, before.hinge)), dot(axis, before.hinge) / (1 + c), axis)
  return Math.atan2(dot(cross(carried, now.hinge), now.line), dot(carried, now.hinge))
}

