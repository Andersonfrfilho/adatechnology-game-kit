/**
 * A synthetic body for the hands' path of a blow (specs/golpe-na-mira-design.md §11 R4, R5): two sphere shells 0.34 m apart, a head sphere and a torso capsule, chest-local (x right,
 * y up, -z forward); every family's stroke at a level, a high and a low aim, as a body and a model would lend them.
 */
import type { ArmShell, Vec3 } from '@adatechnology/game-contracts'

import { MELEE_FAMILIES, solveHandPath } from '../../src'
import type { HandPath, HandPathInput, HandPathPlane, MeleeAttack } from '../../src'

export const SHOULDER_GAP = 0.34
export const NEAR = 0.2
export const FAR = 0.6
export const RIGHT: ArmShell = { joint: [SHOULDER_GAP / 2, 0, 0], near: NEAR, far: FAR }
export const LEFT: ArmShell = { joint: [-SHOULDER_GAP / 2, 0, 0], near: NEAR, far: FAR }
export const HEAD = { centre: [0, 0.25, 0.02] as Vec3, radius: 0.12 }
export const TORSO = { from: [0, -0.08, 0.02] as Vec3, to: [0, -0.55, 0.02] as Vec3, radius: 0.15 }
/** The trunk's share of a stroke's turn, the wrist's range and the tool: synthetic, as a body and a model would lend them. */
export const TRUNK_SHARE = 0.3
export const WRIST_RANGE = 0.87
export const SLIDE = { min: 0.06, max: 0.45, rest: 0.2 }
export const HALF_WIDTH = 0.02
export const AIMS = { level: 0, high: 0.45, low: -0.45 } as const
/** Every exact check: grips on their shells to a micrometre, the impact to a millimetre. */
export const EXACT = 1e-6

export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2])
export const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const plus = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]]
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: Vec3): Vec3 => scale(a, 1 / length(a))

export interface Case {
  readonly name: string
  readonly attack: MeleeAttack
  readonly twoHands: boolean
  readonly toolLength: number
  readonly pitch: number
}

export const cases: Case[] = []
for (const family of MELEE_FAMILIES) {
  for (const attack of family.attacks) {
    const twoHands = attack.stroke.pivot === 'shoulders'
    for (const [aim, pitch] of Object.entries(AIMS)) cases.push({ name: `${family.id}/${attack.id} ${aim}`, attack, twoHands, toolLength: twoHands ? 0.7 : 0.3, pitch })
  }
}

export const directionOf = (pitch: number): Vec3 => [0, Math.sin(pitch), -Math.cos(pitch)]

/** The chest-local sweep of a family: shares of right and up, square to the radius. */
export const sweepOf = (attack: MeleeAttack, radial: Vec3): Vec3 => {
  const share = attack.stroke.sweep ?? { right: 0, up: 1 }
  const raw: Vec3 = [share.right, share.up, 0]
  return unit(plus(raw, radial, -dot(raw, radial)))
}

/** The input of a case at a working grip `rho` from the arc's centre along the aim. */
export const inputOf = (each: Case, rho: number, view: readonly HandPathPlane[] | null = null): HandPathInput => {
  const centre: Vec3 = each.twoHands ? [0, 0, 0] : [...RIGHT.joint]
  const radial = directionOf(each.pitch)
  const grip = plus(centre, radial, rho)
  const sweep = sweepOf(each.attack, radial)
  const turn = each.attack.stroke.windUpTurn
  return {
    path: each.attack.stroke.path,
    working: RIGHT,
    support: each.twoHands ? LEFT : null,
    slide: each.twoHands ? SLIDE : null,
    tool: { length: each.toolLength, butt: 0.05, halfWidth: HALF_WIDTH },
    impact: { grip, tool: radial },
    centre,
    axis: unit(cross(sweep, radial)),
    aim: radial,
    turn: {
      windUp: turn,
      follow: each.attack.stroke.followTurn,
      trunk: each.attack.stroke.path === 'arc' ? TRUNK_SHARE * turn : 0,
      trunkFollow: 0,
      wristLag: each.attack.stroke.wristLag,
      wristRange: WRIST_RANGE,
      minTurnShare: 0,
    },
    clearance: { spheres: [HEAD], capsules: [TORSO] },
    view,
    rest: { grip: plus(RIGHT.joint, [0.08, -0.38, -0.25]), tool: unit([0.1, 0.6, -0.8]) },
  }
}

/** Full reach: the farthest working grip along the aim whose impact both arms land (the decision's own question, bisected). */
export const fullReach = (each: Case, path: HandPath): number => {
  let low = 0.05
  let high = 1.2
  for (let i = 0; i < 30; i++) {
    const middle = (low + high) / 2
    if (solveHandPath(inputOf(each, middle), path).reached) low = middle
    else high = middle
  }
  return low
}

