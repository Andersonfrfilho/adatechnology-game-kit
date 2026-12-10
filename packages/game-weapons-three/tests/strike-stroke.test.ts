/**
 * The stroke of a blow is drawn from its hands' path (specs/golpe-na-mira-design.md §2.4 rev. 3, §11 R5): the table solved in the chest's frame, carried by the chest as it is at
 * each moment. The striking part lands on the decided point; every sample's grips stay in the arms' shells (the synthetic body of the solver's own test); the edge is laid along
 * the striking part's velocity at the impact, so it leads there, and over the strike's chord by at least a half for every family, blunt ones too; a thrust's point leads along
 * the aim; the left hand's stroke is the mirror of the right's; nothing is allocated per frame.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createHandPath, handPathSectionStart, HAND_PATH_SAMPLES, sweepOf, solveHandPath } from '@adatechnology/game-weapons'
import type { BlowPhases, Vec3 } from '@adatechnology/game-contracts'
import type { HandPath, HandPathInput, HandPathSection } from '@adatechnology/game-weapons'

import { createStrikeStroke, sweepInto } from '../src/fx/strike-stroke'
import type { ChestPose, StrikeStroke, StrokePose } from '../src/fx/strike-stroke'
import { EXACT, LEFT, RIGHT, cases, fullReach, inputOf } from '../../game-weapons/tests/support/hand-path-body'
import type { Case } from '../../game-weapons/tests/support/hand-path-body'

const PHASES: BlowPhases = { strike: 0.2, impact: 0.32, recover: 0.5 }
const DURATION = 0.8
const GRIP_LOCAL = new THREE.Vector3(0.08, 0, 0)
const EDGE_LOCAL = new THREE.Vector3(0, 0, 1)
/** The trunk turns about the arc's axis, through its centre, by the share of the stroke the synthetic body gives it (`TRUNK_SHARE` of the solver's test). */
const CHORD_LEAD = 0.5
const IMPACT_LEAD = 0.99
const IMPACT_WITHIN = 0.001
const STEP = 1e-5

const poseOut = (): StrokePose => ({ grip: new THREE.Vector3(), support: new THREE.Vector3(), quaternion: new THREE.Quaternion() })
const chestOut = (): { position: THREE.Vector3; quaternion: THREE.Quaternion } => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion() })

interface Built {
  readonly input: HandPathInput
  readonly path: HandPath
  readonly stroke: StrikeStroke
  readonly strikeLocal: THREE.Vector3
  /** The chest at `time`: turned about the arc's axis through its centre, wound back by the trunk's turn at the strike's start, square at the impact. */
  readonly chestAt: (time: number) => ChestPose
}

const trunkAt = (input: HandPathInput, time: number): number => {
  if (time < PHASES.strike) return input.turn.trunk
  if (time < PHASES.impact) {
    const share = (time - PHASES.strike) / (PHASES.impact - PHASES.strike)
    return input.turn.trunk * (1 - share * share)
  }
  return 0
}

const build = (input: HandPathInput, strikeOffset = 0): Built => {
  const path = solveHandPath(input, createHandPath())
  const strikeLocal = new THREE.Vector3(GRIP_LOCAL.x + input.tool.length, 0, strikeOffset)
  const axis = new THREE.Vector3().fromArray(input.axis)
  const centre = new THREE.Vector3().fromArray(input.centre)
  const chestAt = (time: number): ChestPose => {
    const quaternion = new THREE.Quaternion().setFromAxisAngle(axis, trunkAt(input, time))
    return { quaternion, position: centre.clone().sub(centre.clone().applyQuaternion(quaternion)) }
  }
  const stroke = createStrikeStroke(THREE)
  const before = 1e-3
  stroke.build({
    input, path, phases: PHASES, duration: DURATION, strikeLocal, gripLocal: GRIP_LOCAL, edgeLocal: EDGE_LOCAL,
    impactChest: chestAt(PHASES.impact), beforeImpactChest: chestAt(PHASES.impact - before), before,
  })
  return { input, path, stroke, strikeLocal, chestAt }
}

const headOf = (built: Built, pose: StrokePose): THREE.Vector3 => built.strikeLocal.clone().sub(GRIP_LOCAL).applyQuaternion(pose.quaternion).add(pose.grip)
const worldHeadAt = (built: Built, time: number): THREE.Vector3 => headOf(built, built.stroke.at(time, built.chestAt(time), poseOut()))
const edgeAt = (built: Built, time: number): THREE.Vector3 => EDGE_LOCAL.clone().applyQuaternion(built.stroke.at(time, built.chestAt(time), poseOut()).quaternion)

/** The model's length axis at a pose (grip → striking point). */
const alongOf = (built: Built, pose: StrokePose): THREE.Vector3 => built.strikeLocal.clone().sub(GRIP_LOCAL).normalize().applyQuaternion(pose.quaternion)

/** The time of a sample of a section (the windup and the recovery are eased: their share is inverted here). */
const timeOf = (section: HandPathSection, share: number): number => {
  const unease = (eased: number): number => {
    let low = 0
    let high = 1
    for (let i = 0; i < 60; i++) {
      const middle = (low + high) / 2
      if (middle * middle * (3 - 2 * middle) < eased) low = middle
      else high = middle
    }
    return (low + high) / 2
  }
  if (section === 'windup') return unease(share) * PHASES.strike
  if (section === 'strike') return PHASES.strike + share * (PHASES.impact - PHASES.strike)
  if (section === 'follow') return PHASES.impact + share * (PHASES.recover - PHASES.impact)
  return PHASES.recover + unease(share) * (DURATION - PHASES.recover)
}

const fullReachInput = (each: Case): HandPathInput => inputOf(each, fullReach(each, createHandPath()))

const mirror = (a: readonly number[]): Vec3 => [-a[0]!, a[1]!, a[2]!]
/** The left hand's blow: the right's reflected across the body's middle (the axis, a turn's, reflects and turns over). */
const mirrored = (input: HandPathInput): HandPathInput => ({
  ...input,
  working: { ...LEFT },
  support: input.support ? { ...RIGHT } : null,
  impact: { grip: mirror(input.impact.grip), tool: mirror(input.impact.tool) },
  centre: mirror(input.centre),
  axis: [input.axis[0], -input.axis[1], -input.axis[2]],
  aim: mirror(input.aim),
  rest: input.rest ? { grip: mirror(input.rest.grip), tool: mirror(input.rest.tool) } : null,
})

describe('the stroke of a blow, drawn from its hands\' path', () => {
  for (const each of cases) {
    it(`${each.name}: the striking part lands on the point, every sample's grips stay in their shells, the edge leads into the impact`, () => {
      const input = fullReachInput(each)
      const built = build(input)
      const point = new THREE.Vector3().fromArray(input.impact.grip).addScaledVector(new THREE.Vector3().fromArray(input.impact.tool), input.tool.length)
      expect(worldHeadAt(built, PHASES.impact).distanceTo(point), 'the striking part on the point').toBeLessThan(IMPACT_WITHIN)
      const working = new THREE.Vector3().fromArray(input.working.joint)
      const support = input.support ? new THREE.Vector3().fromArray(input.support.joint) : null
      for (const section of ['windup', 'strike', 'follow', 'recover'] as const) {
        for (let k = 0; k <= HAND_PATH_SAMPLES[section]; k++) {
          const sample = built.path.samples[handPathSectionStart(section) + k]!
          const pose = built.stroke.localAt(timeOf(section, sample.share), poseOut())
          const label = `${section} ${sample.share.toFixed(2)}`
          const reach = pose.grip.distanceTo(working)
          expect(reach, `${label}: working grip in its shell`).toBeGreaterThanOrEqual(input.working.near - EXACT)
          expect(reach, `${label}: working grip in its shell`).toBeLessThanOrEqual(input.working.far + EXACT)
          if (!support || !input.support) continue
          const held = pose.support.distanceTo(support)
          expect(held, `${label}: support grip in its shell`).toBeGreaterThanOrEqual(input.support.near - EXACT)
          expect(held, `${label}: support grip in its shell`).toBeLessThanOrEqual(input.support.far + EXACT)
        }
      }
      const velocity = worldHeadAt(built, PHASES.impact).sub(worldHeadAt(built, PHASES.impact - STEP)).normalize()
      if (input.path === 'thrust') {
        const along = alongOf(built, built.stroke.at(PHASES.impact, built.chestAt(PHASES.impact), poseOut()))
        expect(along.dot(velocity), 'the point leads along the aim').toBeGreaterThanOrEqual(IMPACT_LEAD)
      } else {
        expect(edgeAt(built, PHASES.impact).dot(velocity), 'the edge leads at the impact').toBeGreaterThanOrEqual(IMPACT_LEAD)
        const chord = worldHeadAt(built, PHASES.impact).sub(worldHeadAt(built, PHASES.strike)).normalize()
        expect(edgeAt(built, PHASES.impact).dot(chord), `the edge leads the strike's chord (turn kept ${built.path.turnEffective.toFixed(2)} of ${input.turn.windUp})`).toBeGreaterThanOrEqual(CHORD_LEAD)
      }
    })
  }

  it('a striking point off the model\'s axis (an edge) still lands on the point, the edge leading', () => {
    const each = cases.find((one) => one.name === 'short_blade/slash level')!
    const input = fullReachInput(each)
    const built = build(input, 0.02)
    const length = built.strikeLocal.clone().sub(GRIP_LOCAL).length()
    const point = new THREE.Vector3().fromArray(input.impact.grip).addScaledVector(new THREE.Vector3().fromArray(input.impact.tool), length)
    expect(worldHeadAt(built, PHASES.impact).distanceTo(point)).toBeLessThan(IMPACT_WITHIN)
    const velocity = worldHeadAt(built, PHASES.impact).sub(worldHeadAt(built, PHASES.impact - STEP)).normalize()
    const edge = EDGE_LOCAL.clone().addScaledVector(built.strikeLocal.clone().sub(GRIP_LOCAL).normalize(), -0.02 / length).normalize()
    expect(edge.applyQuaternion(built.stroke.at(PHASES.impact, built.chestAt(PHASES.impact), poseOut()).quaternion).dot(velocity)).toBeGreaterThanOrEqual(IMPACT_LEAD)
  })

  it('the left hand\'s stroke is the mirror of the right\'s', () => {
    for (const each of cases) {
      const right = fullReachInput(each)
      const ours = build(right)
      const theirs = build(mirrored(right))
      for (let time = 0; time <= DURATION; time += 0.01) {
        const a = ours.stroke.localAt(time, poseOut())
        const b = theirs.stroke.localAt(time, poseOut())
        expect(b.grip.distanceTo(new THREE.Vector3(-a.grip.x, a.grip.y, a.grip.z)), `${each.name} at ${time.toFixed(2)} s`).toBeLessThan(IMPACT_WITHIN)
        const headA = headOf(ours, a)
        expect(headOf(theirs, b).distanceTo(new THREE.Vector3(-headA.x, headA.y, headA.z)), `${each.name} striking part at ${time.toFixed(2)} s`).toBeLessThan(IMPACT_WITHIN)
      }
    }
  })

  it('sweeps across the view the way the family does, mirrored for a left hand, tilted with the aim', () => {
    const share = { right: -0.7, up: -0.7 }
    const level = new THREE.Vector3(0.6, 0, -0.8)
    const got = sweepInto(share, level, false, new THREE.Vector3())
    expect(got.toArray().map((x) => Number(x.toFixed(6)))).toEqual(sweepOf('slash', [0.6, 0, -0.8])!.map((x) => Number(x.toFixed(6))))
    const left = sweepInto(share, level, true, new THREE.Vector3())
    expect(left.y).toBeCloseTo(got.y, 6)
    expect(left.x).toBeCloseTo(-got.x, 6)
    const down = new THREE.Vector3(0, -0.6, -0.8)
    expect(sweepInto({ right: 0, up: 1 }, down, false, new THREE.Vector3()).dot(down)).toBeCloseTo(0, 6)
  })

  it('allocates nothing per frame', () => {
    let made = 0
    class CountedVector3 extends THREE.Vector3 { constructor(x?: number, y?: number, z?: number) { super(x, y, z); made++ } }
    class CountedQuaternion extends THREE.Quaternion { constructor(x?: number, y?: number, z?: number, w?: number) { super(x, y, z, w); made++ } }
    class CountedMatrix4 extends THREE.Matrix4 { constructor() { super(); made++ } }
    const counted = { ...THREE, Vector3: CountedVector3, Quaternion: CountedQuaternion, Matrix4: CountedMatrix4 } as unknown as typeof THREE
    const input = fullReachInput(cases.find((one) => one.name === 'two_hand_swing/swing level')!)
    const reference = build(input)
    const stroke = createStrikeStroke(counted)
    const chest = chestOut()
    stroke.build({
      input, path: reference.path, phases: PHASES, duration: DURATION, strikeLocal: reference.strikeLocal, gripLocal: GRIP_LOCAL, edgeLocal: EDGE_LOCAL,
      impactChest: reference.chestAt(PHASES.impact), beforeImpactChest: reference.chestAt(PHASES.impact - 1e-3), before: 1e-3,
    })
    const out = poseOut()
    made = 0
    for (let frame = 0; frame < 1000; frame++) stroke.at((frame / 1000) * DURATION, chest, out)
    expect(made).toBe(0)
  })
})
