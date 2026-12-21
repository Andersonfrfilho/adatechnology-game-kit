import { describe, expect, it } from 'vitest'

import { DEFAULT_SKILL, bodyAnimationsOf } from '../src/skeleton/animation-catalogue'
import { fightGuardOf } from '../src/skeleton/handedness'
import {
  FACE_BLOCKS_TO_GO_LOW,
  HIGH_GUARD_TESTS,
  LOW_LOOK,
  blowHeightFor,
  blowHeightOf,
  bodyBlowHeightOf,
  bodyBlowOf,
  bodyBlowPlaceOf,
  bodyBlowPointOf,
  bodyComboOf,
  bodyLeadOf,
  bodyHurtPlaceOf,
  bodyTargetOf,
  createBodyBlowLayer,
  guardCoversBlow,
  guardLevelOf,
  lowBlockPointOf,
  lowGuardPoseOf,
} from '../src/skeleton/body-blows'
import { compileSequence, samplePose } from '../src/skeleton/demo-sequences'
import { bodyShellOf } from '../src/skeleton/interaction/shell'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, poseSlot } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'

/**
 * Blows to the body (owner, 2026-12-19: "golpes por baixo"): who reads a high guard goes to the body, a guard dropped to the trunk stops a body blow on the forearm and leaves the face open, a
 * blow to the stomach folds the body forward over the feet and one to the ribs bends it over the side hit.
 */
const BODIES: readonly [string, Skeleton][] = [
  ['man', buildSkeleton(bodyMeasuresOf({ stature: 1.756, sex: 'male', age: 30 }))],
  ['woman', buildSkeleton(bodyMeasuresOf({ stature: 1.628, sex: 'female', age: 30 }))],
  ['child', buildSkeleton(bodyMeasuresOf({ stature: 1.15, sex: 'male', age: 6 }))],
]
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`
const guardOf = (skeleton: Skeleton): Float64Array => {
  const animation = bodyAnimationsOf(skeleton, DEFAULT_SKILL).find((entry) => entry.id === 'fight_guard')!
  const pose = createPose(skeleton)
  samplePose(compileSequence(skeleton, fightGuardOf(animation, 'L')), 0, pose)
  return pose
}
const jointAt = (skeleton: Skeleton, pose: Float64Array, id: string): [number, number, number] => {
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, pose, posed)
  const j = skeleton.index.get(id)! * 3
  return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!]
}

describe('where a blow goes', () => {
  it('the look takes the guard and the fists down past LOW_LOOK degrees; a guard covers its own height only', () => {
    expect(guardLevelOf(0)).toBe('high')
    expect(guardLevelOf(-LOW_LOOK + 1)).toBe('high')
    expect(guardLevelOf(-LOW_LOOK - 1)).toBe('low')
    expect(blowHeightOf(10)).toBe('head')
    expect(blowHeightOf(-30)).toBe('body')
    expect(guardCoversBlow('high', 'head')).toBe(true)
    expect(guardCoversBlow('high', 'body')).toBe(false)
    expect(guardCoversBlow('low', 'body')).toBe(true)
    expect(guardCoversBlow('low', 'head')).toBe(false)
  })

  it('a body reads the guard: a high guard that stopped one of its face blows, or its face blows stopped twice in a row, send it to the body; a low guard back to the head', () => {
    // a high guard is tested with a blow to the face first; once it stopped one, the body goes under it
    expect(blowHeightFor({ guard: 'high', faceBlocked: 0 })).toBe('head')
    expect(blowHeightFor({ guard: 'high', faceBlocked: HIGH_GUARD_TESTS })).toBe('body')
    expect(blowHeightFor({ guard: 'low', faceBlocked: 5 })).toBe('head')
    expect(blowHeightFor({ guard: null, faceBlocked: 0 })).toBe('head')
    expect(blowHeightFor({ guard: null, faceBlocked: FACE_BLOCKS_TO_GO_LOW - 1 })).toBe('head')
    expect(blowHeightFor({ guard: null, faceBlocked: FACE_BLOCKS_TO_GO_LOW })).toBe('body')
    // the jab digs into the stomach, the cross and the hook go round to the ribs; the shove stays on the chest; the combination comes back to the face with the other hand
    expect(bodyTargetOf('jab')).toBe('stomach')
    expect(bodyTargetOf('punch_right')).toBe('ribs')
    expect(bodyTargetOf('hook')).toBe('ribs')
    expect(bodyTargetOf('shove_two_hands')).toBeNull()
    expect(bodyComboOf('jab')).toEqual({ first: 'jab', target: 'stomach', then: 'punch_right' })
    expect(bodyComboOf('punch_right')).toEqual({ first: 'punch_right', target: 'ribs', then: 'jab' })
    expect(bodyBlowOf(bodyBlowPlaceOf('ribs', -1))).toEqual({ target: 'ribs', side: -1 })
    expect(bodyBlowOf('face')).toBeNull()
  })

  it('a fighter going to the body takes turns between the stomach and the ribs, among the strikes that reach', () => {
    // the first body blow: the first that reaches; then the other target when a strike that reaches goes there
    expect(bodyLeadOf(['jab', 'punch_right'], null)).toBe('jab')
    expect(bodyLeadOf(['jab', 'punch_right'], 'stomach')).toBe('punch_right')
    expect(bodyLeadOf(['jab', 'punch_right'], 'ribs')).toBe('jab')
    // only the jab reaches: the stomach again, rather than nothing
    expect(bodyLeadOf(['jab'], 'stomach')).toBe('jab')
    expect(bodyLeadOf([], 'stomach')).toBeNull()
  })

  it('the stomach and the ribs are on the front of the trunk, between the lower ribs and the waist; the ribs on the side facing the fist', () => {
    for (const [name, skeleton] of BODIES) {
      const shell = bodyShellOf(skeleton)
      const posed = createPosedSkeleton(skeleton)
      poseSkeleton(skeleton, createPose(skeleton), posed)
      const torso = skeleton.measures.sections.torso
      const out = new Float64Array(6)
      bodyBlowPointOf(shell, posed, 'stomach', 1, 0, out)
      const stomach = [...out.slice(0, 3)]
      bodyBlowPointOf(shell, posed, 'ribs', 1, 0, out)
      const ribsL = [...out.slice(0, 3)]
      bodyBlowPointOf(shell, posed, 'ribs', -1, 0, out)
      const ribsR = [...out.slice(0, 3)]
      console.log(`body blows: ${name}: stomach at ${cm(stomach[1]!)} (lower ribs ${cm(torso.underbust.height)}, waist ${cm(torso.waist.height)}), ${cm(stomach[2]!)} ahead; ribs ${cm(ribsL[0]!)} to the side`)
      expect(stomach[1]).toBeLessThan(torso.underbust.height + 0.01)
      expect(stomach[1]).toBeGreaterThan(torso.waist.height - 0.01)
      expect(Math.abs(stomach[0]!)).toBeLessThan(0.005)
      expect(stomach[2]).toBeGreaterThan(0.03)
      expect(ribsL[0]).toBeGreaterThan(0.05)
      expect(ribsR[0]).toBeLessThan(-0.05)
      expect(ribsL[1]).toBeGreaterThan(stomach[1]!)
      expect(bodyBlowHeightOf(skeleton, 'ribs')).toBeGreaterThan(bodyBlowHeightOf(skeleton, 'stomach'))
    }
  })
})

describe('the low guard', () => {
  it('drops the elbows onto the flanks and the forearms in front of the stomach: a body blow stops on the forearm, ahead of the trunk; the fists come down from the face', () => {
    for (const [name, skeleton] of BODIES) {
      const shell = bodyShellOf(skeleton)
      const high = guardOf(skeleton)
      const low = createPose(skeleton)
      const miss = lowGuardPoseOf(skeleton, shell, high, low)
      const posed = createPosedSkeleton(skeleton)
      poseSkeleton(skeleton, low, posed)
      const point = new Float64Array(6)
      const block = new Float64Array(6)
      const highWrist = jointAt(skeleton, high, 'wristL')
      const lowWrist = jointAt(skeleton, low, 'wristL')
      const elbow = jointAt(skeleton, low, 'elbowL')
      for (const target of ['stomach', 'ribs'] as const) {
        for (const hand of ['L', 'R'] as const) {
          const side = hand === 'L' ? 1 : -1
          bodyBlowPointOf(shell, posed, target, side, 0, point)
          // a fist from a metre in front, at the blow's height
          lowBlockPointOf(skeleton, posed, hand, point[1]!, point[0]!, point[1]!, point[2]! + 1, 0.01, block)
          console.log(`low guard: ${name} ${target} (${hand}): the fist stops on the forearm ${cm(block[2]! - point[2]!)} ahead of the trunk, ${cm(Math.abs(block[1]! - point[1]!))} off the blow's height`)
          // the forearm is in front of the trunk where the blow comes: the fist stops before the skin
          expect(block[2]! - point[2]!).toBeGreaterThan(0.02)
          expect(Math.abs(block[1]! - point[1]!)).toBeLessThan(0.08)
        }
      }
      console.log(`low guard: ${name}: solved within ${cm(miss)}; the lead wrist from ${cm(highWrist[1])} to ${cm(lowWrist[1])} high, the elbow at ${cm(elbow[1])} (waist ${cm(skeleton.measures.sections.torso.waist.height)})`)
      expect(miss).toBeLessThan(0.04)
      expect(lowWrist[1]).toBeLessThan(highWrist[1] - 0.1)
      expect(elbow[1]).toBeLessThan(skeleton.measures.sections.torso.underbust.height)
    }
  })
})

describe('taking a blow to the body', () => {
  it('to the stomach: the trunk folds forward and the head drops, the hips go back over feet that stay where they stood', () => {
    for (const [name, skeleton] of BODIES) {
      const layer = createBodyBlowLayer(skeleton)
      const rest = createPose(skeleton)
      const hit = createPose(skeleton)
      layer.lay(hit, 'stomach', 1)
      const before = { head: jointAt(skeleton, rest, 'head'), pelvis: jointAt(skeleton, rest, 'pelvis'), ankle: jointAt(skeleton, rest, 'ankleL') }
      const after = { head: jointAt(skeleton, hit, 'head'), pelvis: jointAt(skeleton, hit, 'pelvis'), ankle: jointAt(skeleton, hit, 'ankleL') }
      const head = [after.head[0] - before.head[0], after.head[1] - before.head[1], after.head[2] - before.head[2]]
      const pelvisBack = after.pelvis[2] - after.ankle[2] - (before.pelvis[2] - before.ankle[2])
      const feet = Math.hypot(after.ankle[0] - before.ankle[0], after.ankle[2] - before.ankle[2])
      console.log(`stomach: ${name}: the head ${cm(head[2]!)} forward and ${cm(-head[1]!)} down, the pelvis ${cm(-pelvisBack)} back over the feet, the feet moved ${cm(feet)}`)
      expect(hit[poseSlot(skeleton, 'lumbar', 'flexion')]).toBeGreaterThan(10)
      expect(head[2]).toBeGreaterThan(0.05)
      expect(head[1]).toBeLessThan(-0.03)
      expect(pelvisBack).toBeLessThan(-0.01)
      expect(feet).toBeLessThan(0.002)
    }
  })

  it('to the ribs: the trunk bends over the side hit, the head toward it; the hand of that side closes over the ribs', () => {
    for (const [name, skeleton] of BODIES) {
      const layer = createBodyBlowLayer(skeleton)
      const rest = createPose(skeleton)
      const head0 = jointAt(skeleton, rest, 'head')
      for (const [place, sign] of [['ribsL', 1], ['ribsR', -1]] as const) {
        const hit = createPose(skeleton)
        layer.lay(hit, place, 1)
        const head = jointAt(skeleton, hit, 'head')
        const hurt = bodyHurtPlaceOf(skeleton, place)
        console.log(`ribs: ${name} ${place}: the head ${cm((head[0] - head0[0]) * sign)} toward the side hit, ${cm(head[2] - head0[2])} forward; the ${hurt.side} hand to ${cm(hurt.at[0])} across`)
        expect((head[0] - head0[0]) * sign).toBeGreaterThan(0.03)
        expect(hurt.side).toBe(sign > 0 ? 'L' : 'R')
        expect(Math.sign(hurt.at[0])).toBe(sign)
      }
      const stomach = bodyHurtPlaceOf(skeleton, 'stomach')
      expect(stomach.side).toBe('R')
      expect(Math.abs(stomach.at[0])).toBeLessThan(0.005)
    }
  })

  it('half the weight is half the fold; no weight leaves the pose alone', () => {
    const skeleton = BODIES[0]![1]
    const layer = createBodyBlowLayer(skeleton)
    const none = createPose(skeleton)
    layer.lay(none, 'stomach', 0)
    expect([...none].every((value) => value === 0)).toBe(true)
    const half = createPose(skeleton)
    layer.lay(half, 'stomach', 0.5)
    expect(half[poseSlot(skeleton, 'lumbar', 'flexion')]).toBeCloseTo(9, 6)
  })
})
