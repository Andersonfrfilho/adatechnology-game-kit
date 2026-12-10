/**
 * Told the body's own arm (`HandPathInput.hold`), the hands' path asks only tools that arm holds (specs/golpe-na-mira-design.md §2.4 rev. 4, §2.5, R6): the tool turns through the
 * blow as the stroke draws it, the hand rigid on it, and every strike and follow-through sample's is asked of the arm (the windup and the recovery turn between ends it holds). The arm here is a stand-in for the body's trial: a two-bone arm whose elbow swivels to
 * keep the wrist's bend inside the ellipse of its four ranges and the forearm's twist inside its own. Checked against every strike and follow-through sample of every one-hand arc family:
 * before the arm was asked, the strike's start bent the wrist past its range (a chop's turned with its 2 rad windup while the forearm hardly turns).
 */
import { HAND_FIST, HAND_PALM } from '@adatechnology/game-contracts'
import type { Vec3 } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { MELEE_FAMILIES, createHandPath, handPathSectionStart, HAND_PATH_SAMPLES, solveHandPath } from '../src'
import type { HandPathHold, HandPathInput, MeleeAttack } from '../src'
import { HEAD, RIGHT, TORSO, cross, dot, length, minus, plus, scale, unit } from './support/hand-path-body'

const DEGREE = Math.PI / 180
/** A grown arm (metres) and the AAOS ranges of `ARM_JOINT_LIMITS` (game-characters-three), the reach's swivel and forearm turn (`ARM_REACH`). */
const BONES = {
  upper: 0.3, fore: 0.26, least: 0.16, most: 0.555, pole: unit([0.55, -1, 0.25]), swivel: 1.5,
  flexion: 80 * DEGREE, extension: 70 * DEGREE, radial: 20 * DEGREE, ulnar: 30 * DEGREE, twist: 1.6,
}
/** Steps of the stand-in's swivel scan (radians). */
const FINE = 0.01
const SLACK = 1e-3

const rotate = (a: Vec3, axis: Vec3, angle: number): Vec3 => {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const across = cross(axis, a)
  return plus(plus(scale(a, c), across, s), axis, dot(axis, a) * (1 - c))
}

/** The twist (radians) of the hand group in the forearm bone's frame about its line, the way game-characters-three's reach measures it. */
const twistOf = (shoulder: Vec3, elbow: Vec3, forearm: Vec3, fingers: Vec3, back: Vec3): number => {
  const along = unit(minus(elbow, shoulder))
  const fold = unit(plus(forearm, along, -dot(forearm, along)))
  const x = cross(fold, along)
  const y = scale(forearm, -1)
  const z = cross(x, y)
  const thumb = cross(fingers, back)
  // a right hand's group: x = −back, y = −fingers, z = −(fingers × back)
  const gx = scale(back, -1)
  const gy = scale(fingers, -1)
  const gz = scale(thumb, -1)
  const m = [[dot(x, gx), dot(x, gy), dot(x, gz)], [dot(y, gx), dot(y, gy), dot(y, gz)], [dot(z, gx), dot(z, gy), dot(z, gz)]]
  // the twist about y of the swing-twist split: 2·atan2(q.y, q.w), with q from the matrix
  const w = Math.sqrt(Math.max(0, 1 + m[0]![0]! + m[1]![1]! + m[2]![2]!)) / 2
  const qy = w > 1e-6 ? (m[0]![2]! - m[2]![0]!) / (4 * w) : Math.sqrt(Math.max(0, 1 - m[0]![0]! + m[1]![1]! - m[2]![2]!)) / 2
  let twist = 2 * Math.atan2(qy, w)
  if (twist > Math.PI) twist -= 2 * Math.PI
  return Math.abs(twist)
}

/** How far past its ranges the best swivel leaves a right hand on `grip` (0: inside): the wrist's ellipse measure and the forearm's turn over its range, the larger. */
const pastRange = (grip: Vec3, fingers: Vec3, back: Vec3): number => {
  const shoulder = RIGHT.joint
  const wrist0 = plus(plus(grip, fingers, -HAND_FIST.along - HAND_PALM.fromWrist), back, HAND_FIST.depth)
  const line = unit(minus(wrist0, shoulder))
  const distance = Math.max(BONES.least, Math.min(BONES.most, length(minus(wrist0, shoulder))))
  const wrist = plus(shoulder, line, distance)
  const cosine = (BONES.upper ** 2 + distance ** 2 - BONES.fore ** 2) / (2 * BONES.upper * distance)
  const sine = Math.sqrt(1 - cosine * cosine)
  const base = unit(plus(BONES.pole, line, -dot(BONES.pole, line)))
  const thumb = cross(fingers, back)
  let best = Infinity
  for (let turn = -BONES.swivel; turn <= BONES.swivel + 1e-9; turn += FINE) {
    const elbow = plus(plus(shoulder, line, BONES.upper * cosine), rotate(base, line, turn), BONES.upper * sine)
    const forearm = unit(minus(wrist, elbow))
    const x = dot(forearm, fingers)
    const y = dot(forearm, back)
    const z = -dot(forearm, thumb)
    const across = Math.hypot(y, z)
    const swing = Math.atan2(across, x)
    const flexion = across > 1e-12 ? (swing * y) / across : 0
    const deviation = across > 1e-12 ? (swing * z) / across : 0
    const bend = Math.hypot(flexion / (flexion >= 0 ? BONES.flexion : BONES.extension), deviation / (deviation >= 0 ? BONES.ulnar : BONES.radial))
    const twist = twistOf(shoulder, elbow, forearm, fingers, back) / BONES.twist
    best = Math.min(best, Math.max(0, bend - 1, twist - 1))
  }
  return best
}

/** A hand the arm holds at rest-straight: the wrist forward and down of the shoulder, the forearm's line its fingers', the forearm unturned (its bone's x is the hand group's). */
const heldHand = (wrist: Vec3): { grip: Vec3; fingers: Vec3; back: Vec3 } => {
  const shoulder = RIGHT.joint
  const line = unit(minus(wrist, shoulder))
  const distance = length(minus(wrist, shoulder))
  const cosine = (BONES.upper ** 2 + distance ** 2 - BONES.fore ** 2) / (2 * BONES.upper * distance)
  const base = unit(plus(BONES.pole, line, -dot(BONES.pole, line)))
  const elbow = plus(plus(shoulder, line, BONES.upper * cosine), base, BONES.upper * Math.sqrt(1 - cosine * cosine))
  const fingers = unit(minus(wrist, elbow))
  const along = unit(minus(elbow, shoulder))
  const fold = unit(plus(fingers, along, -dot(fingers, along)))
  // the group's x is the bone's x, and a right hand's back is minus it
  const back = scale(cross(fold, along), -1)
  const grip = plus(plus(wrist, fingers, HAND_FIST.along + HAND_PALM.fromWrist), back, -HAND_FIST.depth)
  return { grip, fingers, back }
}

/** The hand rigid on the tool: the fingers along its edge, the haft out of the fist toward the thumb (`fingers × back` is minus the tool). */
const handOn = (tool: Vec3, edge: Vec3): { fingers: Vec3; back: Vec3 } => ({ fingers: edge, back: cross(edge, tool) })
/** The stand-in arm's answer for a sample (the body's trial, `HandPathHold.holds`), and how many times it was asked. */
const armOf = (): { hold: Pick<HandPathHold, 'holds'>; asked: { count: number } } => {
  const asked = { count: 0 }
  return {
    asked,
    hold: {
      holds: (sample) => {
        asked.count++
        const hand = handOn(sample.tool as Vec3, sample.edge as Vec3)
        return pastRange(sample.grip as Vec3, hand.fingers, hand.back) <= SLACK
      },
    },
  }
}

/** A one-hand arc at a held impact: the haft across the fist toward the thumb, the edge leading down the sweep, the arc's axis across both. */
const inputOf = (attack: MeleeAttack, hold: Pick<HandPathHold, 'holds'> | null): HandPathInput => {
  const hand = heldHand(plus(RIGHT.joint, [0.04, -0.2, -0.36]))
  const tool = scale(cross(hand.fingers, hand.back), -1)
  const edge = unit(plus(scale(hand.fingers, 1), tool, -dot(hand.fingers, tool)))
  const axis = unit(cross(edge, tool))
  const turn = attack.stroke.windUpTurn
  return {
    path: 'arc',
    working: { ...RIGHT, near: 0.12, far: 0.62 },
    support: null,
    slide: null,
    tool: { length: 0.3, butt: 0.05, halfWidth: 0.02 },
    impact: { grip: hand.grip, tool },
    centre: [...RIGHT.joint],
    axis,
    aim: edge,
    turn: { windUp: turn, follow: attack.stroke.followTurn, trunk: 0.3 * turn, trunkFollow: 0, wristLag: attack.stroke.wristLag, wristRange: 50 * DEGREE, minTurnShare: 0 },
    clearance: { spheres: [HEAD], capsules: [TORSO] },
    view: null,
    rest: { grip: plus(RIGHT.joint, [0.08, -0.38, -0.25]), tool: unit([0.1, 0.6, -0.8]) },
    hold: hold ? { impactEdge: hand.fingers, restEdge: null, holds: hold.holds } : null,
  }
}

const oneHandArcs = MELEE_FAMILIES.flatMap((family) => family.attacks.filter((attack) => attack.stroke.path === 'arc' && attack.stroke.pivot !== 'shoulders').map((attack) => ({ family, attack })))

describe('the hands\' path asks only tools the body\'s arm holds', () => {
  it('the impact the cases start from is one the arm holds', () => {
    const input = inputOf(oneHandArcs[0]!.attack, armOf().hold)
    const hand = handOn(input.impact.tool as Vec3, input.hold!.impactEdge as Vec3)
    expect(pastRange(input.impact.grip as Vec3, hand.fingers, hand.back)).toBe(0)
  })
  for (const { family, attack } of oneHandArcs) {
    it(`${family.id} ${attack.id}: every strike and follow-through sample's tool is one the arm holds, and the blow keeps a turn`, () => {
      const arm = armOf()
      const path = solveHandPath(inputOf(attack, arm.hold), createHandPath())
      const counted = arm.asked.count
      for (const sample of path.samples) {
        expect(dot(sample.edge as Vec3, sample.tool as Vec3), `${sample.section} ${sample.share.toFixed(2)}: the edge square to the tool`).toBeCloseTo(0, 9)
        if (sample.section === 'windup' || sample.section === 'recover') continue
        const hand = handOn(sample.tool as Vec3, sample.edge as Vec3)
        expect(pastRange(sample.grip as Vec3, hand.fingers, hand.back), `${sample.section} ${sample.share.toFixed(2)}: past the wrist's or the forearm's range`).toBeLessThanOrEqual(SLACK)
      }
      // the windup's and the recovery's samples are asked too (specs/golpe-na-mira-design.md §12.13): this arm lays none of them (`HandPathHold.lay` absent), so `path.held` speaks for
      // them as well, and the strike's and the follow-through's are the ones it holds
      for (const sample of path.samples) if (sample.section === 'strike' || sample.section === 'follow') expect(sample.held, `${sample.section} ${sample.share.toFixed(2)}`).toBe(true)
      expect(path.turnEffective).toBeGreaterThan(0)
      // asked while the table is built, of every sample: a bounded number of trials per table
      expect(counted).toBeGreaterThan(0)
      expect(counted).toBeLessThan(600)
    })
    it(`${family.id} ${attack.id}: a strike or follow sample's tool is the impact's turned with it about the axis`, () => {
      const input = inputOf(attack, armOf().hold)
      const path = solveHandPath(input, createHandPath())
      const impactEdge = input.hold!.impactEdge
      for (const section of ['strike', 'follow'] as const) {
        const start = handPathSectionStart(section)
        for (let k = 0; k <= HAND_PATH_SAMPLES[section]; k++) {
          const sample = path.samples[start + k]!
          expect(dot(sample.edge as Vec3, rotate([...impactEdge], [...input.axis], sample.turn + sample.cock)), `${section} ${k}`).toBeGreaterThan(1 - 1e-9)
        }
      }
    })
  }
  it('an arm that holds nothing refuses the blow: the path does not fit', () => {
    const input = inputOf(oneHandArcs[0]!.attack, { holds: () => false })
    const path = solveHandPath(input, createHandPath())
    expect(path.held).toBe(false)
    expect(path.fits).toBe(false)
  })
  it('an arm that holds everything leaves the table as no arm does', () => {
    const attack = oneHandArcs[0]!.attack
    const free = solveHandPath(inputOf(attack, null), createHandPath())
    const told = solveHandPath(inputOf(attack, { holds: () => true }), createHandPath())
    expect(told.turnEffective).toBe(free.turnEffective)
    told.samples.forEach((sample, k) => expect(sample.grip).toEqual(free.samples[k]!.grip))
  })
})
