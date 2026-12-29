import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '../src/index'

const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
const at = (pose: pure.MixablePose, joint: string): readonly number[] => [...pose.position.slice(body.index.get(joint)! * 3, body.index.get(joint)! * 3 + 3)]
const angle = (pose: pure.MixablePose, joint: string, axis = 'flexion'): number => pose.angles[pure.poseSlot(body, joint, axis)]!
const lastOf = (id: string): pure.MixablePose => {
  const clip = pure.ground.groundAnimationsOf(body).find((one) => one.id === id)!
  const posed = pure.createPosedSkeleton(body)
  const pose = pure.createPose(body)
  pure.samplePose(pure.compileSequence(body, clip), clip.duration - 1e-6, pose)
  pure.poseSkeleton(body, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(body).volume, clip, clip.duration - 1e-6, posed)
  return pure.mixablePoseOf(body, posed)
}
const lying = { back: pure.limpFaceUp(body, lastOf('knockout_back')), left: pure.limpOnSide(body, lastOf('knockout_left'), 'L'), right: pure.limpOnSide(body, lastOf('knockout_right'), 'R'), prone: pure.limpFaceDown(body, lastOf('prone_idle')) }
const COUNT = 150

describe('how the dead stand', () => {
  const stances = [...pure.undeadStancesOf(body), ...pure.undeadTwistedStancesOf(body)]
  it('stands on both its feet, on slack knees', () => {
    for (const stance of stances) {
      expect(Math.abs(stance.low)).toBeLessThan(1e-6)
      expect(Math.abs(at(stance, 'ankleL')[1]! - at(stance, 'ankleR')[1]!)).toBeLessThan(0.03)
      for (const knee of ['kneeL', 'kneeR']) expect(angle(stance, knee)).toBeGreaterThanOrEqual(13.9)
    }
  })
  it('a twisted one has its knees nearer to each other than its feet', () => {
    for (const stance of pure.undeadTwistedStancesOf(body)) expect(Math.abs(at(stance, 'kneeL')[0]! - at(stance, 'kneeR')[0]!)).toBeLessThan(0.6 * Math.abs(at(stance, 'ankleL')[0]! - at(stance, 'ankleR')[0]!))
  })
})

/** Metres the arms or the trunk, and the legs, are over the floor. */
const PARTS = pure.ground.GROUND_PARTS
const HIND = PARTS.map((_, n) => n).filter((n) => /^(heel|arch|ball|toes|shank|knee|thigh)/.test(PARTS[n]!))
const FORE = PARTS.map((_, n) => n).filter((n) => /^(trunk|neck|head|upperArm|elbow|forearm|hand|fingers)/.test(PARTS[n]!))
const endsOf = (skeleton: pure.Skeleton, pose: pure.MixablePose): readonly [fore: number, hind: number] => {
  const posed = pure.createPosedSkeleton(skeleton)
  posed.position.set(pose.position)
  posed.orientation.set(pose.orientation)
  const { volume } = pure.ground.groundOf(skeleton)
  return [FORE, HIND].map((parts) => pure.ground.lowestOfParts(volume, posed, parts, new Float64Array(3))) as [number, number]
}
/** Metres the hips, and the arms, the legs and the head together at their lowest, are over the floor. */
const HIPS = PARTS.map((_, n) => n).filter((n) => /^(pelvis|buttock)/.test(PARTS[n]!))
const hipsOf = (pose: pure.MixablePose): number => {
  const posed = pure.createPosedSkeleton(body)
  posed.position.set(pose.position)
  posed.orientation.set(pose.orientation)
  return pure.ground.lowestOfParts(pure.ground.groundOf(body).volume, posed, HIPS, new Float64Array(3))
}
/** Metres the hips of a body that lies may be off the floor: a plank on its elbows and its toes had them 16 cm up. */
const LIES = 0.08
/** Metres either end may hang while the other carries: the change from one hold to the next. */
const HANGS = 0.09

describe('how the dead get up', () => {
  for (const way of ['hauled', 'folded', 'relapse'] as const) {
    const standing = (way === 'folded' ? pure.undeadTwistedStancesOf(body) : pure.undeadStancesOf(body))[0]!
    const count = Math.round((COUNT * pure.undeadRiseSecondsOf(way)) / pure.UNDEAD_RISE_SECONDS)
    const rises = pure.undeadRisesOf(body, lying, standing, count, way)
    for (const side of ['back', 'left', 'right', 'front'] as const) {
      it(`${way} from its ${side}: to the place the crowd stands it, without a jump`, () => {
        const { frames, exit, off } = rises[side]
        expect(frames.length).toBe(count)
        expect(Math.hypot(at(frames.at(-1)!, 'pelvis')[0]! - exit.x, at(frames.at(-1)!, 'pelvis')[2]! - exit.z)).toBeLessThan(1e-6)
        expect(off).toBeLessThan(0.15)
        const steps = frames.slice(1).map((frame, k) => Math.hypot(...at(frame, 'pelvis').map((v, n) => v - at(frames[k]!, 'pelvis')[n]!)))
        // the one whose legs give comes down: faster than a body moves itself, slower than a free fall from its hips (4.2 m/s)
        expect(Math.max(...steps)).toBeLessThan(way === 'relapse' ? 0.11 : 0.08)
      })
      it(`${way} from its ${side}: its legs are never in the air, nor its arms while it lies`, () => {
        for (const frame of rises[side].frames) {
          const [fore, hind] = endsOf(body, frame)
          expect(Math.min(fore, hind)).toBeGreaterThan(-0.01)
          expect(hind).toBeLessThan(HANGS)
          if (at(frame, 'pelvis')[1]! < 0.3 && at(frame, 'thoracic')[1]! < 0.35) expect(fore).toBeLessThan(HANGS)
        }
      })
      it(`${way} from its ${side}: its hips are on the floor until its knees are under it`, () => {
        // lying: the thighs as low as the hips or lower by less than they would be with a knee under them
        const { frames } = rises[side]
        const hauled = frames.findIndex((frame) => at(frame, 'pelvis')[1]! > 0.3)
        const lasts = frames.slice(0, hauled).reduce((last, frame, k) => (angle(frame, 'hipL') < 25 && angle(frame, 'hipR') < 25 && angle(frame, 'kneeL') < 25 ? k : last), 0)
        expect(lasts).toBeGreaterThan(COUNT * 0.12)
        for (const frame of frames.slice(0, lasts)) expect(hipsOf(frame)).toBeLessThan(LIES)
      })
    }
  }
  it('folded backwards from its back: on its feet all along, head down behind them on the way, up where it stood', () => {
    const frames = pure.undeadBackRiseOf(body, lying.back, pure.undeadStancesOf(body)[0]!, COUNT)
    const folds = new Float64Array(3)
    let lowestHead = 9
    let was: readonly number[] | null = null
    frames.forEach((frame, k) => {
      pure.spineFoldsAt(k / (COUNT - 1), folds)
      const drawn = { position: Float64Array.from(frame.position), orientation: Float64Array.from(frame.orientation), angles: frame.angles, low: 0 }
      pure.foldSpine(body, drawn, folds)
      const [fore, hind] = endsOf(body, drawn)
      expect(Math.min(fore, hind)).toBeGreaterThan(-0.01)
      expect(hind).toBeLessThan(HANGS)
      if (at(drawn, 'pelvis')[1]! > 0.75) lowestHead = Math.min(lowestHead, at(drawn, 'head')[1]!)
      const head = at(drawn, 'head')
      if (was) expect(Math.hypot(...head.map((v, n) => v - was![n]!))).toBeLessThan(0.2)
      was = head
    })
    expect(lowestHead).toBeLessThan(0.55)
    expect(Math.hypot(at(frames.at(-1)!, 'pelvis')[0]!, at(frames.at(-1)!, 'pelvis')[2]!)).toBeLessThan(1e-6)
  })
  it('a twisted one sits between its own heels on the way', () => {
    const { frames } = pure.undeadRisesOf(body, lying, pure.undeadTwistedStancesOf(body)[0]!, COUNT, 'folded').front
    expect(frames.some((frame) => at(frame, 'pelvis')[1]! < 0.4 && angle(frame, 'kneeL') > 128 && angle(frame, 'pelvis') < 30 && Math.abs(at(frame, 'ankleL')[0]! - at(frame, 'ankleR')[0]!) > 0.4)).toBe(true)
  })
})

describe('a foot broken round', () => {
  it('turns the foot about its ankle and leaves the rest and the floor alone', () => {
    const whole = pure.undeadStancesOf(body)[0]!
    const broken = { position: Float64Array.from(whole.position), orientation: Float64Array.from(whole.orientation), angles: whole.angles, low: whole.low }
    pure.breakFoot(body, broken, 'L', Math.PI / 2)
    const way = (pose: pure.MixablePose): number => Math.atan2(at(pose, 'toesL')[0]! - at(pose, 'ankleL')[0]!, at(pose, 'toesL')[2]! - at(pose, 'ankleL')[2]!)
    expect(way(broken) - way(whole)).toBeCloseTo(Math.PI / 2, 1)
    expect(at(broken, 'toesL')[1]).toBeCloseTo(at(whole, 'toesL')[1]!, 2)
    for (const joint of ['ankleL', 'kneeL', 'toesR', 'head']) expect(at(broken, joint)).toEqual(at(whole, joint))
  })
  it('some have one, never both, turned as far as declared', () => {
    const feet = Array.from({ length: 4000 }, (_, seed) => pure.brokenFeetOf(seed))
    const broken = feet.filter(([left, right]) => left !== 0 || right !== 0)
    expect(broken.length / feet.length).toBeCloseTo(pure.UNDEAD_BROKEN_FOOT.share, 1)
    for (const [left, right] of broken) {
      expect(left * right === 0).toBe(true)
      const degrees = (Math.abs(left + right) * 180) / Math.PI
      expect(degrees).toBeGreaterThanOrEqual(pure.UNDEAD_BROKEN_FOOT.least)
      expect(degrees).toBeLessThanOrEqual(pure.UNDEAD_BROKEN_FOOT.most)
    }
  })
})

describe('one way after another', () => {
  const stances = pure.undeadStancesOf(body)
  const pool = [...stances, ...pure.undeadTwistedStancesOf(body)].map((pose) => ({ frames: [pose] }))
  it('goes through the pool with no jump, on legs that stay', () => {
    const out = pure.createMixablePose(body)
    const met = new Set<number>()
    let was: Float64Array | null = null
    for (let t = 0; t < 400; t += 1 / 30) {
      pure.undeadMedley(body, stances[0]!, pool, 0, t, 41, 1, out)
      for (const joint of ['hipL', 'kneeR', 'ankleL']) expect(angle(out, joint, joint === 'ankleL' ? 'dorsiflexion' : 'flexion')).toBe(angle(stances[0]!, joint, joint === 'ankleL' ? 'dorsiflexion' : 'flexion'))
      if (was) expect(Math.max(...out.angles.map((value, slot) => Math.abs(value - was![slot]!)))).toBeLessThan(3)
      was = Float64Array.from(out.angles)
      pool.forEach(({ frames }, n) => {
        if (Math.abs(angle(frames[0]!, 'elbowL') - angle(out, 'elbowL')) < 1e-9 && Math.abs(angle(frames[0]!, 'shoulderL') - angle(out, 'shoulderL')) < 1e-9) met.add(n)
      })
    }
    expect(met.size).toBe(pool.length)
  })
})
