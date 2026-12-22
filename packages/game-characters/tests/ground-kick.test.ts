import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * Kicking a body on the floor (owner, 2026-12-21: "chutar quem está no chão"): the stomp near, the low kick farther; the head or the ribs, the one under the look; the foot comes onto the top of
 * that part of the body as it lies and stops there (it does not go into the body); the body curls up or turns its head away and is pushed a little.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const WOMAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.62, sex: 'female', age: 34, build: 1, muscularity: 'medium' }))

/** A body knocked out on its back, lying across the kicker's way (the kicker's frame: +z its front), its head to the kicker's left, its region `on` (0 the head, 1 the ribs) `ahead` metres in front of the kicker. */
const lyingAt = (skeleton: pure.Skeleton, ahead: number, on = 1): { posed: pure.PosedSkeleton; points: Float64Array } => {
  const animation = pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === 'knockout_back')!
  const compiled = pure.compileSequence(skeleton, animation)
  const pose = pure.createPose(skeleton)
  const t = animation.duration - 1e-6
  pure.samplePose(compiled, t, pose)
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, t, posed)
  const points = pure.groundKickPointsOf(skeleton, posed, new Float64Array(6))
  // turned a quarter (its head to +x) and put `ahead` in front of the kicker, the region `on` on the kicker's line
  const ribsX = points[on * 3]!, ribsZ = points[on * 3 + 2]!
  const out = new Float64Array(6)
  for (let i = 0; i < 2; i++) {
    const x = points[i * 3]! - ribsX, z = points[i * 3 + 2]! - ribsZ
    out[i * 3] = -z
    out[i * 3 + 1] = points[i * 3 + 1]!
    out[i * 3 + 2] = ahead + x
  }
  return { posed, points: out }
}

describe('kicking a body on the floor', () => {
  it('stomps a body near, kicks low a body farther, not one out of reach', () => {
    expect(pure.groundKickKindOf(0.3)).toBe('stomp')
    expect(pure.groundKickKindOf(pure.GROUND_KICK.stompWithin)).toBe('stomp')
    expect(pure.groundKickKindOf(0.7)).toBe('low')
    expect(pure.groundKickKindOf(pure.GROUND_KICK.reach + 0.01)).toBeNull()
  })

  it('aims at the top of the head and of the ribs as the body lies: above the floor, the ribs higher than the head, the head toward the head end', () => {
    for (const skeleton of [MAN, WOMAN]) {
      const { points } = lyingAt(skeleton, 0.6)
      expect(points[1], 'head top').toBeGreaterThan(0.12)
      expect(points[1], 'head top').toBeLessThan(0.3)
      expect(points[4], 'ribs top').toBeGreaterThan(0.15)
      expect(points[4], 'ribs top').toBeLessThan(0.35)
      // the head 0.3 m or more from the ribs along the body
      expect(Math.hypot(points[0]! - points[3]!, points[2]! - points[5]!)).toBeGreaterThan(0.28)
    }
  }, 60000)

  it('takes the region under the look: the head looking at the head, the ribs looking at the ribs, none looking away', () => {
    const { points } = lyingAt(MAN, 0.6)
    const eye = [0, 1.65, 0]
    const lookAt = (i: number): number[] => {
      const d = [points[i * 3]! - eye[0]!, points[i * 3 + 1]! - eye[1]!, points[i * 3 + 2]! - eye[2]!]
      const l = Math.hypot(d[0]!, d[1]!, d[2]!)
      return d.map((v) => v / l)
    }
    expect(pure.groundKickRegionOf(eye, lookAt(0), points)).toBe('head')
    expect(pure.groundKickRegionOf(eye, lookAt(1), points)).toBe('ribs')
    expect(pure.groundKickRegionOf(eye, [0, 0, 1], points)).toBeNull()
    expect(pure.groundKickRegionOf(eye, [0, 1, 0], points)).toBeNull()
  }, 60000)

  it.each([
    ['stomp', 0.45],
    ['low', 0.75],
  ] as const)('the %s meets the head and the ribs (the stomp on their top, the low kick on their near side) and stops there: the foot within 3 cm of the point (the room lands a kick 6 cm short at most), never under the surface', (kind, ahead) => {
    for (const skeleton of [MAN, WOMAN]) {
      const id = pure.kickClipId(kind, 'R')
      const animation = pure.kickAnimationOf(skeleton, id)
      const compiled = pure.compileSequence(skeleton, animation)
      const contact = animation.keys.find((k) => k.label === 'contact')!.t
      const leg = pure.createKickLeg(skeleton, 'R', kind)
      for (const [i, region] of pure.GROUND_KICK_REGIONS.entries()) {
        const { points } = lyingAt(skeleton, ahead, i)
        const pose = pure.createPose(skeleton)
        pure.samplePose(compiled, contact, pose)
        const at = Float64Array.from(leg.pointOf(pose))
        // the body lies on the line of the kicking leg (the kicker squares up to it)
        const top = Float64Array.from(points.subarray(i * 3, i * 3 + 3))
        top[0] = top[0]! + at[0]!
        const target = pure.groundKickAimOf(kind, region, top, [0, 1], new Float64Array(3))
        const short = leg.aim(pose, target, 1, at)
        const foot = leg.pointOf(pose)
        const miss = Math.hypot(foot[0]! - target[0]!, foot[1]! - target[1]!, foot[2]! - target[2]!)
        expect(short, `${kind} ${region}: stopped short`).toBeLessThanOrEqual(0.03)
        expect(miss, `${kind} ${region}: the foot from the point at the contact`).toBeLessThanOrEqual(0.03)
        // into the body: the stomp comes down, so under the top is in it; the low kick swings in level along +z, so past the point along its way is in it (a hair under the top is the side of the part)
        if (kind === 'stomp') expect(foot[1]! - top[1]!, `${kind} ${region}: the heel under the top`).toBeGreaterThan(-0.01)
        else expect(foot[2]! - top[2]!, `${kind} ${region}: the instep past the top along its swing`).toBeLessThan(0)
      }
    }
  }, 120000)

  it('the stomp comes down on the heel, the low kick swings in on the instep: the heel lower than the toes at the stomp, the foot pointed at the low kick', () => {
    for (const kind of pure.GROUND_KICK_KINDS) {
      const animation = pure.kickAnimationOf(MAN, pure.kickClipId(kind, 'R'))
      const contact = animation.keys.find((k) => k.label === 'contact')!
      const armed = animation.keys.find((k) => k.label === 'strike')!
      const pose = pure.createPose(MAN)
      pure.samplePose(pure.compileSequence(MAN, animation), contact.t, pose)
      const posed = pure.createPosedSkeleton(MAN)
      pure.poseSkeleton(MAN, pose, posed)
      const y = (id: string): number => posed.position[MAN.index.get(id)! * 3 + 1]!
      if (kind === 'stomp') {
        expect(y('toesR')).toBeGreaterThan(y('ankleR') - 0.08)
        // the knee raised over the foot at the knee armed: the thigh near level
        expect(armed.angles['hipR.flexion']).toBeGreaterThan(60)
      } else {
        expect(contact.angles['ankleR.dorsiflexion']).toBeLessThan(-20)
        expect(contact.angles['kneeR.flexion'] ?? 0).toBeLessThan(30)
      }
    }
  }, 60000)

  it('the body takes it: kicked in the ribs it curls up, in the head it turns away from the kick, and the reaction comes and goes', () => {
    const pose = pure.createPose(MAN)
    pure.layGroundKickReaction(MAN, pose, 'ribs', 1, 1)
    expect(pose[pure.poseSlot(MAN, 'hipL', 'flexion')]).toBeGreaterThan(20)
    expect(pose[pure.poseSlot(MAN, 'kneeR', 'flexion')]).toBeGreaterThan(20)
    expect(pose[pure.poseSlot(MAN, 'lumbar', 'flexion')]).toBeGreaterThan(10)
    const left = pure.createPose(MAN)
    const right = pure.createPose(MAN)
    pure.layGroundKickReaction(MAN, left, 'head', 1, 1)
    pure.layGroundKickReaction(MAN, right, 'head', -1, 1)
    const twist = pure.poseSlot(MAN, 'neck', 'twist')
    expect(Math.sign(left[twist]!)).toBe(-Math.sign(right[twist]!))
    expect(Math.abs(left[twist]!)).toBeGreaterThan(20)
    expect(pure.groundKickReactionWeightOf(0)).toBe(0)
    expect(pure.groundKickReactionWeightOf(pure.GROUND_KICK.rise)).toBeCloseTo(1, 6)
    expect(pure.groundKickReactionWeightOf(0.5)).toBeGreaterThan(0)
    expect(pure.groundKickReactionWeightOf(pure.GROUND_KICK.seconds)).toBe(0)
    expect(pure.GROUND_KICK.push.ribs).toBeGreaterThan(pure.GROUND_KICK.push.head)
  })
})
