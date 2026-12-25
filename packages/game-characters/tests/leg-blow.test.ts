import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** A blow to a leg (`createLegBlowLayer`): the hips come down over feet that stay, the leg swept leaves the floor and comes back, and nothing goes past a joint's range or jumps. */
const BODIES = [
  ['a woman', { stature: 1.62, sex: 'female', age: 30, build: 1.2, muscularity: 'medium' }],
  ['an old man', { stature: 1.68, sex: 'male', age: 75, build: 1, muscularity: 'weak' }],
  ['a tall man', { stature: 1.9, sex: 'male', age: 30, build: 1, muscularity: 'medium' }],
].map(([id, spec]) => [id as string, pure.buildSkeleton(pure.bodyMeasuresOf(spec as Parameters<typeof pure.bodyMeasuresOf>[0]))] as const)
const STEP = 1 / 60
const placed = (skeleton: pure.Skeleton, pose: Float64Array): pure.PosedSkeleton => {
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pose, posed)
  return posed
}

describe.each(BODIES)('a blow to a leg of %s', (_, skeleton) => {
  const at = (posed: pure.PosedSkeleton, id: string, axis: number): number => posed.position[skeleton.index.get(id)! * 3 + axis]!
  const layer = pure.createLegBlowLayer(skeleton)
  const stances = [pure.createPose(skeleton), pure.kickGuardPoseOf(skeleton)]
  const blowOf = (part: pure.LegBlowPart, side: 'L' | 'R', share = 1): pure.LegBlow => ({ part, side, share, away: [0, -1] })

  it('the hips come down at once and are back at its end, the feet where they stood', () => {
    for (const stance of stances) for (const part of ['thigh', 'shin'] as const) for (const side of ['L', 'R'] as const) {
      const before = placed(skeleton, stance)
      const other = side === 'L' ? 'R' : 'L'
      let last = Float64Array.from(stance)
      let drop = 0, jump = 0, slid = 0, swept = 0, lifted = 0
      for (let t = 0; t <= pure.legBlowSecondsOf(part) + STEP; t += STEP) {
        const pose = Float64Array.from(stance)
        layer.lay(pose, blowOf(part, side), t)
        const now = placed(skeleton, pose)
        drop = Math.max(drop, at(before, 'pelvis', 1) - at(now, 'pelvis', 1))
        const moved = (id: string): number => Math.hypot(at(now, id, 0) - at(before, id, 0), at(now, id, 2) - at(before, id, 2))
        slid = Math.max(slid, moved(`toes${other}`), part === 'thigh' ? moved(`toes${side}`) : 0)
        swept = Math.max(swept, moved(`toes${side}`))
        // a foot that goes is off the floor
        if (part === 'shin' && moved(`toes${side}`) > 0.04) lifted = Math.max(lifted, 0.01 - (at(now, `toes${side}`, 1) - at(before, `toes${side}`, 1)))
        for (let k = 3; k < pose.length; k++) jump = Math.max(jump, Math.abs(pose[k]! - last[k]!))
        last = pose
      }
      console.log(`${part}${side}: hips ${(drop * 100).toFixed(1)} cm, a joint ${jump.toFixed(1)} deg a frame, standing foot ${(slid * 1000).toFixed(1)} mm, foot hit ${(swept * 100).toFixed(1)} cm`)
      expect(drop / skeleton.measures.hipHeight).toBeGreaterThan(0.065)
      expect(jump).toBeLessThan(16)
      expect(slid).toBeLessThan(0.005)
      expect(lifted).toBeLessThanOrEqual(0)
      if (part === 'shin') expect(swept).toBeGreaterThan(0.1)
      for (let k = 0; k < last.length; k++) expect(Math.abs(last[k]! - stance[k]!)).toBeLessThan(k < 3 ? Infinity : 0.6)
    }
  })

  it('shows less for a fist and for one that fights', () => {
    const dropOf = (share: number): number => {
      const pose = Float64Array.from(stances[0]!)
      layer.lay(pose, blowOf('thigh', 'L', share), 0.2)
      return at(placed(skeleton, stances[0]!), 'pelvis', 1) - at(placed(skeleton, pose), 'pelvis', 1)
    }
    const shares = [pure.legBlowShareOf({ fist: false, trained: false }), pure.legBlowShareOf({ fist: false, trained: true }), pure.legBlowShareOf({ fist: true, trained: true })]
    expect(dropOf(shares[0]!)).toBeGreaterThan(dropOf(shares[1]!))
    expect(dropOf(shares[1]!)).toBeGreaterThan(dropOf(shares[2]!))
    expect(dropOf(shares[2]!)).toBeGreaterThan(0.015)
  })

  it('what a stretch of time adds takes the pose from the one to the other', () => {
    for (const part of ['thigh', 'shin'] as const) {
      const [from, to] = [Float64Array.from(stances[1]!), Float64Array.from(stances[1]!)]
      layer.lay(from, blowOf(part, 'L'), 0.05)
      layer.lay(from, blowOf(part, 'L'), 0.05 + STEP, 0.05)
      layer.lay(to, blowOf(part, 'L'), 0.05 + STEP)
      const [a, b] = [placed(skeleton, from), placed(skeleton, to)]
      for (const id of ['pelvis', 'hipL', 'kneeL', 'ankleL', 'head']) for (const axis of [0, 1, 2]) expect(Math.abs(at(a, id, axis) - at(b, id, axis))).toBeLessThan(0.012)
    }
  })
})
