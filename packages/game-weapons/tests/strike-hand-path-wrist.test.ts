/**
 * Told the working arm (`HandPathInput.wrist`), the hands' path asks only hands that arm holds (specs/golpe-na-mira-design.md §2.4 rev. 4, R6): the hand turns with the tool through
 * the blow, and at every sample some swivel of the elbow keeps the wrist's bend inside the ellipse of its four ranges and the forearm's turn inside its own. Checked here on its own
 * arithmetic, a fine swivel scan of an arm built from the same bones, against every sample of every one-hand arc family: before the bound, the windup's hands bent the wrist past its
 * range (a chop's hand turned with its 2 rad windup while the forearm hardly turns).
 */
import { HAND_FIST, HAND_PALM } from '@adatechnology/game-contracts'
import type { ArmBones, Vec3 } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { MELEE_FAMILIES, createHandPath, handPathSectionStart, HAND_PATH_SAMPLES, solveHandPath } from '../src'
import type { HandPathInput, HandPathSample, MeleeAttack } from '../src'
import { HEAD, RIGHT, TORSO, cross, dot, length, minus, plus, scale, unit } from './support/hand-path-body'

const DEGREE = Math.PI / 180
/** A grown arm (metres) and the AAOS ranges of `ARM_JOINT_LIMITS` (game-characters-three), the reach's swivel and forearm turn (`ARM_REACH`). */
const BONES: ArmBones = {
  upper: 0.3, fore: 0.26, least: 0.16, most: 0.555, pole: unit([0.55, -1, 0.25]), swivel: 1.5,
  flexion: 80 * DEGREE, extension: 70 * DEGREE, radial: 20 * DEGREE, ulnar: 30 * DEGREE, twist: 1.6,
}
/** A fine swivel scan: the solver steps 0.05 rad, this one 0.01. */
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

/** A one-hand arc at a held impact: the haft across the fist toward the thumb, the edge leading down the sweep, the arc's axis across both. */
const inputOf = (attack: MeleeAttack, withArm: boolean): HandPathInput => {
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
    wrist: withArm ? { bones: BONES, side: 'R', impact: { fingers: hand.fingers, back: hand.back }, rest: null } : null,
  }
}

/** The hand of a strike or follow sample: the impact's turned with the tool about the axis by the sample's turn and cock. */
const arcHand = (input: HandPathInput, sample: HandPathSample): { fingers: Vec3; back: Vec3 } => ({
  fingers: rotate([...input.wrist!.impact.fingers], [...input.axis], sample.turn + sample.cock),
  back: rotate([...input.wrist!.impact.back], [...input.axis], sample.turn + sample.cock),
})

const oneHandArcs = MELEE_FAMILIES.flatMap((family) => family.attacks.filter((attack) => attack.stroke.path === 'arc' && attack.stroke.pivot !== 'shoulders').map((attack) => ({ family, attack })))

describe('the hands\' path asks only hands the working arm holds', () => {
  it('the impact the cases start from is one the arm holds', () => {
    const input = inputOf(oneHandArcs[0]!.attack, true)
    expect(pastRange(input.impact.grip as Vec3, input.wrist!.impact.fingers as Vec3, input.wrist!.impact.back as Vec3)).toBe(0)
  })
  for (const { family, attack } of oneHandArcs) {
    it(`${family.id} ${attack.id}: every strike and follow-through sample's hand, turned with the tool, has its wrist and forearm in range`, () => {
      const withArm = inputOf(attack, true)
      const path = solveHandPath(withArm, createHandPath())
      const from = handPathSectionStart('strike')
      const to = handPathSectionStart('follow') + HAND_PATH_SAMPLES.follow
      for (let k = from; k <= to; k++) {
        const sample = path.samples[k]!
        const hand = arcHand(withArm, sample)
        expect(pastRange(sample.grip as Vec3, hand.fingers, hand.back), `${sample.section} ${sample.share.toFixed(2)}: past the wrist's or the forearm's range`).toBeLessThanOrEqual(SLACK)
      }
      expect(path.turnEffective).toBeGreaterThan(0)
    })
    it(`${family.id} ${attack.id}: every windup and recovery sample's hand lies on the tool as at the impact and has its wrist and forearm in range`, () => {
      const withArm = inputOf(attack, true)
      const path = solveHandPath(withArm, createHandPath())
      const impact = withArm.wrist!.impact
      const thumb = cross([...impact.fingers], [...impact.back])
      const inHand = [dot([...withArm.impact.tool], [...impact.fingers]), dot([...withArm.impact.tool], [...impact.back]), dot([...withArm.impact.tool], thumb)]
      for (const section of ['windup', 'recover'] as const) {
        const start = handPathSectionStart(section)
        for (let k = 0; k <= HAND_PATH_SAMPLES[section]; k++) {
          const sample = path.samples[start + k]!
          const fingers = sample.fingers as Vec3
          const back = sample.back as Vec3
          const tool = plus(plus(scale(fingers, inHand[0]!), back, inHand[1]!), cross(fingers, back), inHand[2]!)
          expect(dot(tool, sample.tool as Vec3), `${section} ${k}: the hand lies on the tool`).toBeGreaterThan(1 - 1e-6)
          expect(pastRange(sample.grip as Vec3, fingers, back), `${section} ${k}: past the wrist's or the forearm's range`).toBeLessThanOrEqual(SLACK)
        }
      }
    })
  }
  it('a hand no swivel holds refuses the blow: the path does not fit', () => {
    const input = inputOf(oneHandArcs[0]!.attack, true)
    // the hand turned half a turn about the forearm: past its ±1.6 rad
    const turned: HandPathInput = { ...input, wrist: { ...input.wrist!, impact: { fingers: input.wrist!.impact.fingers, back: scale([...input.wrist!.impact.back], -1) } } }
    const path = solveHandPath(turned, createHandPath())
    expect(path.held).toBe(false)
    expect(path.fits).toBe(false)
  })
})
