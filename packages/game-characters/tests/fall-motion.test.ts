import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * How a fall and a rise move (owner, 2026-12-20: "a queda está muito robotizada e ao levantar também"; `fall-motion.ts`): the joints in sequence, the descent accelerating, the rebound at
 * the impact, the limp arms of a knockout, the hand on the floor and on the thigh in a rise. One adult man; the ground clips are solved on first read.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const ground = pure.ground.groundOf(MAN)
const animationOf = (id: string): pure.ground.GroundAnimation => pure.ground.groundAnimationsOf(MAN).find((a) => a.id === id)!
const jointAt = (posed: pure.PosedSkeleton, id: string): [number, number, number] => {
  const j = MAN.index.get(id)! * 3
  return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!]
}

/** The frames of a planned fall as it is played, 120 a second from its start to 0.1 s past its settling (without the rock after the impact when `rocks` is false): the pose and the placed body. */
const framesOf = (plan: pure.FallPlan, from?: Float64Array, rocks = true): { seconds: number; pose: Float64Array; posed: pure.PosedSkeleton }[] => {
  const animation = animationOf(plan.down)
  const motion = pure.fallMotionOf(MAN, plan, undefined, rocks)
  const frames: { seconds: number; pose: Float64Array; posed: pure.PosedSkeleton }[] = []
  for (let seconds = 0; seconds <= motion.settle + 0.1; seconds += 1 / 120) {
    const pose = pure.createPose(MAN)
    const t = motion.sample(seconds, pose, from)
    const posed = pure.createPosedSkeleton(MAN)
    pure.poseSkeleton(MAN, pose, posed, false)
    pure.ground.placeGroundFrame(ground.volume, animation, t, posed)
    frames.push({ seconds, pose, posed })
  }
  return frames
}

const PLANS = (): readonly pure.FallPlan[] => [
  pure.fallOf(MAN, { direction: [0, 1], cause: 'sweep', energy: 1 }, undefined, 'complete')!,
  pure.fallOf(MAN, { direction: [0, -1], cause: 'knockout', energy: 1 })!,
  pure.fallOf(MAN, { direction: [1, -0.2], cause: 'knockout', energy: 1 })!,
  pure.fallOf(MAN, { direction: [0, -1], cause: 'shove', energy: 0.7 })!,
  pure.fallOf(MAN, { direction: [-1, 0], cause: 'shove', energy: 0.9 })!,
  pure.fallOf(MAN, { direction: [0, 1], cause: 'shove', energy: 1 }, undefined, 'complete')!,
]

describe('fall motion: the arms of a body with tone', () => {
  it('go out with the pitch of the trunk: while the trunk leans less than 20 degrees both wrists stay 10 cm under the shoulders (no sleepwalker arms held out level)', () => {
    const plans: [string, pure.FallPlan][] = [
      ['sweep', pure.fallOf(MAN, { direction: [0, 1], cause: 'sweep', energy: 1 }, undefined, 'complete')!],
      ['shove from behind', pure.fallOf(MAN, { direction: [0, 1], cause: 'shove', energy: 1 }, undefined, 'complete')!],
      ['shove from behind, caught on the hands', pure.fallOf(MAN, { direction: [0, 1], cause: 'shove', energy: 0.9 }, undefined, 'partial')!],
      ['shove back', pure.fallOf(MAN, { direction: [0, -1], cause: 'shove', energy: 0.7 })!],
      ['shove to a side', pure.fallOf(MAN, { direction: [-1, 0], cause: 'shove', energy: 0.9 })!],
    ]
    for (const [name, plan] of plans) {
      for (const f of framesOf(plan)) {
        const [pelvis, neck] = [jointAt(f.posed, 'pelvis'), jointAt(f.posed, 'neck')]
        const lean = (Math.acos((neck[1] - pelvis[1]) / Math.hypot(neck[0] - pelvis[0], neck[1] - pelvis[1], neck[2] - pelvis[2])) * 180) / Math.PI
        if (lean >= 20) continue
        for (const side of ['L', 'R'] as const) {
          expect(jointAt(f.posed, `wrist${side}`)[1], `${name}: wrist${side} at ${f.seconds.toFixed(3)} s (the trunk ${lean.toFixed(0)} degrees)`).toBeLessThan(jointAt(f.posed, `shoulder${side}`)[1] - 0.1)
        }
      }
    }
  }, 120000)

  it('go out no faster than the trunk leans: while it leans under 45 degrees each upper arm is raised ahead or behind at most twice the lean and 15 degrees (review, 2026-12-20: the trunk at 11 degrees, the wrist 19 cm up)', () => {
    const angle = (a: readonly number[], b: readonly number[]): number =>
      (Math.acos(Math.max(-1, Math.min(1, (a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!) / (Math.hypot(a[0]!, a[1]!, a[2]!) * Math.hypot(b[0]!, b[1]!, b[2]!))))) * 180) / Math.PI
    const plans: [string, pure.FallPlan][] = [
      ['sweep', pure.fallOf(MAN, { direction: [0, 1], cause: 'sweep', energy: 1 }, undefined, 'complete')!],
      ['shove from behind', pure.fallOf(MAN, { direction: [0, 1], cause: 'shove', energy: 1 }, undefined, 'complete')!],
      ['shove from behind, caught on the hands', pure.fallOf(MAN, { direction: [0, 1], cause: 'shove', energy: 0.9 }, undefined, 'partial')!],
      ['shove back', pure.fallOf(MAN, { direction: [0, -1], cause: 'shove', energy: 0.7 })!],
      ['shove to a side', pure.fallOf(MAN, { direction: [-1, 0], cause: 'shove', energy: 0.9 })!],
    ]
    for (const [name, plan] of plans) {
      let worst = -Infinity
      for (const f of framesOf(plan)) {
        const [pelvis, neck] = [jointAt(f.posed, 'pelvis'), jointAt(f.posed, 'neck')]
        const lean = angle([neck[0] - pelvis[0], neck[1] - pelvis[1], neck[2] - pelvis[2]], [0, 1, 0])
        if (lean >= 45) break
        for (const side of ['L', 'R'] as const) {
          const [shoulder, elbow] = [jointAt(f.posed, `shoulder${side}`), jointAt(f.posed, `elbow${side}`)]
          // the arm raised ahead (or behind) of the body, off hanging: out to the sides for balance is not the reach this is about
          const arm = Math.abs((Math.atan2(elbow[2] - shoulder[2], shoulder[1] - elbow[1]) * 180) / Math.PI)
          worst = Math.max(worst, arm - 2 * lean)
          expect(arm, `${name}: the ${side} upper arm at ${f.seconds.toFixed(3)} s (the trunk ${lean.toFixed(0)} degrees)`).toBeLessThanOrEqual(2 * lean + 15)
        }
      }
      expect(worst, name).toBeGreaterThan(-Infinity)
    }
  }, 120000)
})

describe('fall motion: the joints in sequence', () => {
  it('the groups move at different frames: the knees give first, the trunk and the head start after them; half way down the trunk and the head lag the pelvis, the head lands last', () => {
    const groups = pure.motionGroupSlotsOf(MAN)
    for (const plan of PLANS()) {
      // the joints alone: the rock after the impact moves the pelvis and the neck again on purpose
      const frames = framesOf(plan, undefined, false)
      const start = frames[0]!.pose
      const distance = (pose: Float64Array, to: Float64Array, g: number): number => {
        let sum = 0
        for (let k = 3; k < pose.length; k++) if (groups[k] === g) sum += (pose[k]! - to[k]!) ** 2
        return Math.sqrt(sum)
      }
      /** When a group starts: the first frame its angles are 3 degrees from where they began. */
      const starts = (group: pure.MotionGroup): number => {
        const g = pure.MOTION_GROUPS.indexOf(group)
        return frames.find((f) => distance(f.pose, start, g) > 3)?.seconds ?? Infinity
      }
      expect(starts('legs'), `${plan.down}: the knees before the trunk`).toBeLessThan(starts('trunk'))
      expect(starts('trunk'), `${plan.down}: the trunk before the head`).toBeLessThanOrEqual(starts('head'))
      // the lag: half way down the legs are ahead of the pelvis or with it, the trunk behind it, the head further behind; at the impact the head still has a way to go
      const motion = pure.fallMotionOf(MAN, plan)
      const at = motion.progress(0.6 * motion.duration, new Float64Array(pure.MOTION_GROUPS.length))
      const share = (group: pure.MotionGroup): number => at[pure.MOTION_GROUPS.indexOf(group)]!
      expect(share('legs'), plan.down).toBeGreaterThanOrEqual(share('pelvis'))
      expect(share('pelvis'), plan.down).toBeGreaterThan(share('trunk'))
      expect(share('trunk'), plan.down).toBeGreaterThan(share('head'))
      const impact = motion.progress(motion.duration, new Float64Array(pure.MOTION_GROUPS.length))
      expect(impact[pure.MOTION_GROUPS.indexOf('pelvis')], plan.down).toBeCloseTo(1, 6)
      expect(impact[pure.MOTION_GROUPS.indexOf('head')]!, `${plan.down}: the head lands after the pelvis`).toBeLessThan(0.97)
    }
  }, 120000)
})

describe('fall motion: gravity', () => {
  it('the centre of mass goes down accelerating: each quarter of the way to the impact drops more than the one before (through the third), the first half under a third of the drop', () => {
    for (const plan of PLANS()) {
      const frames = framesOf(plan)
      const motion = pure.fallMotionOf(MAN, plan)
      const com = new Float64Array(3)
      const heightAt = (seconds: number): number => {
        const frame = frames.reduce((best, f) => (Math.abs(f.seconds - seconds) < Math.abs(best.seconds - seconds) ? f : best))
        pure.interaction.centreOfMass(MAN, frame.posed, com)
        return com[1]!
      }
      // the impact: the pelvis on the floor, where the motion says it is
      const impact = motion.landed
      const pelvis = frames.filter((f) => f.seconds <= motion.duration).map((f) => ({ seconds: f.seconds, y: jointAt(f.posed, 'pelvis')[1] }))
      const lowest = Math.min(...pelvis.map((f) => f.y))
      expect(impact, plan.down).toBeLessThanOrEqual(motion.duration)
      expect(Math.abs(pelvis.find((f) => f.y <= lowest + 0.01)!.seconds - impact), `${plan.down}: the pelvis is down at ${impact.toFixed(2)} s`).toBeLessThan(0.035)
      const h = [0, 0.25, 0.5, 0.75, 1].map((share) => heightAt(share * impact))
      const drop = h[0]! - Math.min(...frames.map((f) => (pure.interaction.centreOfMass(MAN, f.posed, com), com[1]!)))
      expect(drop, plan.down).toBeGreaterThan(0.25)
      const quarters = [h[0]! - h[1]!, h[1]! - h[2]!, h[2]! - h[3]!]
      expect(quarters[1]!, `${plan.down}: the second quarter drops more than the first`).toBeGreaterThan(quarters[0]!)
      expect(quarters[2]!, `${plan.down}: the third more than the second`).toBeGreaterThan(quarters[1]!)
      expect((h[0]! - h[2]!) / drop, `${plan.down}: share of the drop in the first half`).toBeLessThan(0.34)
    }
  }, 120000)

  it('keeps the measured descent: the pelvis under 45 % of the stature in 0.27 s (sweep), 0.32 s (knockout), 0.45 s (shove), as played', () => {
    const stature = MAN.measures.stature
    for (const [plan, measured] of [
      [pure.fallOf(MAN, { direction: [0, 1], cause: 'sweep', energy: 1 }, undefined, 'complete')!, pure.FALL_MEASURED],
      [pure.fallOf(MAN, { direction: [0, -1], cause: 'knockout', energy: 1 })!, pure.FALL_MEASURED_KNOCKOUT],
      [pure.fallOf(MAN, { direction: [0, -1], cause: 'shove', energy: 0.7 })!, pure.FALL_MEASURED_SHOVE],
    ] as const) {
      expect(pure.fallPelvisHeightAt(MAN, plan, measured.within + 0.01), plan.down).toBeLessThan(measured.pelvisBelow * stature)
      expect(pure.fallPelvisHeightAt(MAN, plan, measured.within - 0.04), plan.down).toBeGreaterThan(measured.pelvisBelow * stature)
    }
  }, 120000)

  it("rebounds at the impact and settles on the clip's last posture: the trunk goes on past it, back short of it, then still", () => {
    // a knockout onto the left side: the trunk's lean to the side straightens as it lands (the side's rock turns the pelvis and the neck, not the spine)
    const plan = pure.fallOf(MAN, { direction: [1, -0.2], cause: 'knockout', energy: 1 })!
    const motion = pure.fallMotionOf(MAN, plan)
    const end = pure.createPose(MAN)
    const compiled = pure.compileSequence(MAN, animationOf(plan.down))
    pure.samplePose(compiled, compiled.times[compiled.times.length - 1]! - 1e-6, end)
    const pose = pure.createPose(MAN)
    const lumbar = MAN.slot[MAN.index.get('lumbar')!]! + 1
    const thoracic = MAN.slot[MAN.index.get('thoracic')!]! + 1
    const gaps: number[] = []
    for (let s = motion.duration; s < motion.settle; s += 0.01) {
      motion.sample(s, pose)
      gaps.push(pose[thoracic]! - end[thoracic]! + pose[lumbar]! - end[lumbar]!)
    }
    expect(gaps.some((g) => g > 0.2) && gaps.some((g) => g < -0.2), 'both sides of the last posture').toBe(true)
    motion.sample(motion.settle + 0.5, pose)
    for (let k = 3; k < pose.length; k++) expect(Math.abs(pose[k]! - end[k]!), `slot ${k} settled`).toBeLessThan(1e-6)
  }, 60000)
})

describe('fall motion: the floor', () => {
  it('no hand and no foot under the floor in any frame of any fall', () => {
    for (const plan of PLANS()) {
      for (const frame of framesOf(plan)) {
        for (const id of ['wristL', 'wristR', 'ankleL', 'ankleR', 'toesL', 'toesR', 'head']) expect(jointAt(frame.posed, id)[1], `${plan.down} ${id} at ${frame.seconds.toFixed(2)} s`).toBeGreaterThan(-0.005)
      }
    }
  }, 120000)
})

describe('fall motion: the knockout is limp', () => {
  it('the tone goes in 0.1 s: the layers held over the pose weigh nothing after it', () => {
    expect(pure.KNOCKOUT_TONE_LOSS).toBeLessThanOrEqual(0.1)
    expect(pure.toneAfterKnockout(0)).toBe(1)
    expect(pure.toneAfterKnockout(0.05)).toBeCloseTo(0.5, 6)
    expect(pure.toneAfterKnockout(pure.KNOCKOUT_TONE_LOSS)).toBe(0)
    expect(pure.toneAfterKnockout(2)).toBe(0)
  })

  it('from the guard (the hands at the face) the arms fall: the hands under the shoulders from 0.4 s on (by them, low, once the body is on the floor) and lying on the floor at the end, nothing put out to take the fall', () => {
    const guard = pure.createPose(MAN)
    const guardClip = pure.bodyAnimationsOf(MAN).find((a) => a.id === 'fight_guard')!
    pure.samplePose(pure.compileSequence(MAN, pure.fightGuardOf(guardClip, 'L')), 0, guard)
    const standing = pure.createPosedSkeleton(MAN)
    pure.poseSkeleton(MAN, guard, standing)
    // the guard has the hands up (else the test proves nothing)
    expect(jointAt(standing, 'wristL')[1]).toBeGreaterThan(jointAt(standing, 'shoulderL')[1]! - 0.25)
    for (const direction of [[0, -1], [1, -0.2], [-1, -0.2]] as const) {
      const plan = pure.fallOf(MAN, { direction, cause: 'knockout', energy: 1 })!
      const frames = framesOf(plan, guard)
      for (const frame of frames.filter((f) => f.seconds >= 0.4)) {
        for (const side of ['L', 'R'] as const) {
          const shoulder = jointAt(frame.posed, `shoulder${side}`)[1]
          const wrist = jointAt(frame.posed, `wrist${side}`)[1]
          // the trunk still up: the hand not over the shoulder (3 cm: the upper arm of a body toppling sideways swings level with it); the body on the floor: the hand down by it (a quarter of a metre at most)
          if (shoulder > 0.3) expect(wrist, `${plan.down} wrist${side} at ${frame.seconds.toFixed(2)} s`).toBeLessThan(shoulder + 0.03)
          else expect(wrist, `${plan.down} wrist${side} at ${frame.seconds.toFixed(2)} s, lying`).toBeLessThan(0.25)
        }
      }
      if (plan.down === 'knockout_back') for (const side of ['L', 'R'] as const) expect(jointAt(frames.at(-1)!.posed, `wrist${side}`)[1], `wrist${side} on the floor`).toBeLessThan(0.1)
    }
  }, 120000)
})

describe('rise motion: the arms push', () => {
  /** The frames of a rise as it is played, 60 a second. */
  const riseFrames = (id: string): { t: number; posed: pure.PosedSkeleton; label: string }[] => {
    const animation = animationOf(id)
    const compiled = pure.compileSequence(MAN, animation)
    const motion = pure.createRiseMotion(MAN, compiled, animation)
    const pose = pure.createPose(MAN)
    const frames: { t: number; posed: pure.PosedSkeleton; label: string }[] = []
    for (let t = 0; t < motion.duration; t += 1 / 60) {
      const at = motion.sample(t, pose)
      const posed = pure.createPosedSkeleton(MAN)
      pure.poseSkeleton(MAN, pose, posed, false)
      pure.ground.placeGroundFrame(ground.volume, animation, at, posed)
      frames.push({ t, posed, label: pure.sampleSequence(compiled, t, pure.createPose(MAN)).label })
    }
    return frames
  }

  // the rise from the seat goes up through a squat, never the half kneel or a roll onto the belly (owner, 2026-12-21: "o movimento lateral é deitar novamente"): `seat-rise.test.ts`
  it.each(['get_up', 'knockout_get_up_back', 'knockout_get_up_left', 'knockout_get_up_right', 'shove_get_up_left', 'shove_get_up_forward'])('%s: a hand on the floor pushing for a good part of it, then the half kneel and up', (id) => {
    const frames = riseFrames(id)
    const handDown = frames.filter((f) => Math.min(jointAt(f.posed, 'wristL')[1], jointAt(f.posed, 'wristR')[1]) < 0.1)
    // the wrist a hand's breadth over the floor: the palm on it
    expect(handDown.length / 60, `${id}: seconds with a hand on the floor`).toBeGreaterThan(0.6)
    expect(frames.some((f) => f.label === 'knee'), `${id}: the half kneel`).toBe(true)
    // nothing under the floor
    for (const f of frames) for (const part of ['wristL', 'wristR', 'ankleL', 'ankleR', 'toesL', 'toesR']) expect(jointAt(f.posed, part)[1], `${id} ${part} at ${f.t.toFixed(2)}`).toBeGreaterThan(-0.005)
  }, 120000)

  it.each(['get_up', 'knockout_get_up_back', 'knockout_get_up_left', 'knockout_get_up_right', 'shove_get_up_left', 'shove_get_up_right', 'shove_get_up_forward'])('%s: every step up to the half kneel stays under its two ends (no pop up onto the feet, no ball rolled in the air, no hump as the foot comes forward)', (id) => {
    const animation = animationOf(id)
    const knee = animation.keys.find((k) => !k.between && k.label === 'knee')!
    const frames = riseFrames(id)
    const nearest = (t: number) => frames.reduce((best, f) => (Math.abs(f.t - t) < Math.abs(best.t - t) ? f : best))
    const stops = animation.keys.filter((k) => !k.between && k.t <= knee.t)
    for (let i = 1; i < stops.length; i++) {
      const [a, b] = [nearest(stops[i - 1]!.t), nearest(stops[i]!.t)]
      // the ceiling of a step: the higher of its two ends (a seated head is up; the hands and knees lift the pelvis), and not the hands and knees when neither end is them
      const pelvis = Math.max(jointAt(a.posed, 'pelvis')[1], jointAt(b.posed, 'pelvis')[1])
      const head = Math.max(jointAt(a.posed, 'head')[1], jointAt(b.posed, 'head')[1])
      for (const f of frames.filter((x) => x.t > a.t && x.t < b.t)) {
        // the pelvis never over it by more than 6 cm, the head by more than 15 cm (it lifts off the floor as the body rolls over); straight from a hip to the hands and knees the body stood up
        // on its feet (the pelvis 30 cm over both ends), rolling from the side onto the belly it went through a ball with the pelvis 16 cm over, the foot coming forward lifted it 19 cm
        expect(jointAt(f.posed, 'pelvis')[1], `${id} pelvis at ${f.t.toFixed(2)} s (${stops[i - 1]!.posture} to ${stops[i]!.posture})`).toBeLessThan(pelvis + 0.06)
        expect(jointAt(f.posed, 'head')[1], `${id} head at ${f.t.toFixed(2)} s (${stops[i - 1]!.posture} to ${stops[i]!.posture})`).toBeLessThan(head + 0.15)
      }
    }
  }, 120000)

  it.each(['knockout_get_up_back', 'knockout_get_up_left', 'knockout_get_up_right', 'shove_get_up_left', 'shove_get_up_right'])('%s: the roll onto the belly takes the shoulder and the hip over together, the legs long (not curled into a ball)', (id) => {
    const animation = animationOf(id)
    const ROLL: readonly string[] = ['supine_turn_l', 'roll_side_l', 'roll_side_r', 'prone_turn_l', 'prone_turn_r']
    const from = animation.keys.find((k) => !k.between && ROLL.includes(k.posture))!.t
    // up to lying on the belly (from there the knees come up under the body onto the hands and knees)
    const to = animation.keys.find((k) => !k.between && k.posture === 'prone_rest')!.t
    /** The angle (degrees) between the trunk (pelvis to neck) and a thigh (hip to knee): 180 standing straight, under 90 a knee drawn to the chest. */
    const trunkThigh = (posed: pure.PosedSkeleton, side: 'L' | 'R'): number => {
      const [p, n, h, k] = ['pelvis', 'neck', `hip${side}`, `knee${side}`].map((j) => jointAt(posed, j))
      const u = [n![0] - p![0], n![1] - p![1], n![2] - p![2]]
      const v = [k![0] - h![0], k![1] - h![1], k![2] - h![2]]
      return (Math.acos((u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!) / (Math.hypot(...u) * Math.hypot(...v))) * 180) / Math.PI
    }
    for (const f of riseFrames(id).filter((x) => x.t >= from && x.t <= to)) {
      const [l, r] = [trunkThigh(f.posed, 'L'), trunkThigh(f.posed, 'R')]
      // one leg long under the body and the other at most bent across it; with both knees drawn up (thighs 150 degrees to the trunk and less) the side view read as a body curled into a ball
      expect(Math.max(l, r), `${id} the longer leg at ${f.t.toFixed(2)} s`).toBeGreaterThan(165)
      expect(Math.min(l, r), `${id} the bent leg at ${f.t.toFixed(2)} s`).toBeGreaterThan(140)
    }
  }, 120000)

  it.each(['get_up', 'knockout_get_up_back', 'knockout_get_up_left', 'shove_get_up_right', 'shove_get_up_forward'])('%s: the front knee comes forward low, never over its place in the half kneel (no marching step)', (id) => {
    const animation = animationOf(id)
    const from = animation.keys.find((k) => !k.between && k.posture === 'kneel_both')!.t
    const half = animation.keys.find((k) => !k.between && k.posture.startsWith('kneel_one_hand'))!
    const knee = half.posture.endsWith('_m') ? 'kneeR' : 'kneeL'
    const frames = riseFrames(id)
    const planted = frames.reduce((best, f) => (Math.abs(f.t - half.t) < Math.abs(best.t - half.t) ? f : best))
    // up to the thigh level it went 11 cm over its place, the foot hanging under it, near the height of the hand. 6 cm and not 3 (owner, 2026-12-21): the foot passes under the knee in the
    // air, at least 2 cm off the floor (`rise-base.test.ts`: a foot does not drag), and the knee has to be that much higher for it
    for (const f of frames.filter((x) => x.t > from && x.t < half.t)) expect(jointAt(f.posed, knee)[1], `${id} ${knee} at ${f.t.toFixed(2)} s`).toBeLessThan(jointAt(planted.posed, knee)[1] + 0.06)
  }, 120000)

  it.each(['get_up', 'knockout_get_up_back', 'knockout_get_up_left', 'knockout_get_up_right', 'shove_get_up_back', 'shove_get_up_left', 'shove_get_up_right', 'shove_get_up_forward'])('%s: no hand over its shoulder anywhere in the rise (the arms push and balance low)', (id) => {
    for (const f of riseFrames(id)) {
      // the trunk up off the floor (the shoulder over 0.45 m: lying on the side the upper shoulder is up to 0.4 m and the upper arm comes over the body as it rolls; sitting, kneeling, standing the
      // shoulders are over 0.5 m)
      for (const side of ['L', 'R'] as const) {
        const shoulder = jointAt(f.posed, `shoulder${side}`)[1]
        if (shoulder > 0.45) expect(jointAt(f.posed, `wrist${side}`)[1], `${id} wrist${side} at ${f.t.toFixed(2)} s`).toBeLessThan(shoulder + 0.03)
      }
    }
  }, 120000)

  it('the half kneel puts the hand on the front thigh (the last push): the wrist within 12 cm of the thigh, above it', () => {
    for (const [id, side] of [['kneel_one_hand', 'L'], ['kneel_one_hand_m', 'R']] as const) {
      const solved = ground.posture(id)
      expect(solved.met, id).toBe(true)
      const hip = jointAt(solved.posed, `hip${side}`)
      const knee = jointAt(solved.posed, `knee${side}`)
      const wrist = jointAt(solved.posed, `wrist${side}`)
      // the distance from the wrist to the thigh (the segment from the hip to the knee)
      const d = [knee[0] - hip[0], knee[1] - hip[1], knee[2] - hip[2]]
      const w = [wrist[0] - hip[0], wrist[1] - hip[1], wrist[2] - hip[2]]
      const u = Math.max(0, Math.min(1, (w[0]! * d[0]! + w[1]! * d[1]! + w[2]! * d[2]!) / (d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2)))
      const gap = Math.hypot(w[0]! - u * d[0]!, w[1]! - u * d[1]!, w[2]! - u * d[2]!)
      expect(gap, `${id}: wrist to thigh`).toBeLessThan(0.12)
      expect(wrist[1], `${id}: over the thigh`).toBeGreaterThan(Math.min(hip[1], knee[1]))
    }
  }, 60000)

  it.each(['get_up', 'knockout_get_up_back', 'shove_get_up_left'])('%s: in the last push the hip leads and the head comes last', (id) => {
    const animation = animationOf(id)
    const compiled = pure.compileSequence(MAN, animation)
    const motion = pure.createRiseMotion(MAN, compiled, animation)
    const into = animation.keys.find((k) => !k.between && k.posture === 'stand')!.t
    const before = animation.keys.filter((k) => !k.between && k.t < into).at(-1)!.t
    const pose = pure.createPose(MAN)
    const posed = pure.createPosedSkeleton(MAN)
    /** The heights of the pelvis and the head at time `t` as played. */
    const heights = (t: number): [number, number] => {
      const at = motion.sample(t, pose)
      pure.poseSkeleton(MAN, pose, posed, false)
      pure.ground.placeGroundFrame(ground.volume, animation, at, posed)
      return [jointAt(posed, 'pelvis')[1], jointAt(posed, 'head')[1]]
    }
    const [pelvis0, head0] = heights(before + 1e-4)
    const [pelvis1, head1] = heights(into - 1e-4)
    const [pelvis, head] = heights(before + (into - before) * 0.4)
    expect((pelvis - pelvis0) / (pelvis1 - pelvis0), 'the hip ahead of the head').toBeGreaterThan((head - head0) / (head1 - head0) + 0.05)
  }, 60000)
})

describe('fall motion: the arms of a shove do not open in a cross', () => {
  it('while the body still stands (the pelvis over half its height) with a knee straight (within 25 degrees), no upper arm goes more than 30 degrees out to the side, in every shove fall (review, 2026-12-21: at 44 the arms opened in a cross over straight legs)', () => {
    const unit = (a: readonly number[]): number[] => {
      const l = Math.hypot(a[0]!, a[1]!, a[2]!)
      return [a[0]! / l, a[1]! / l, a[2]! / l]
    }
    const sub = (a: readonly number[], b: readonly number[]): number[] => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!]
    const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!
    const degrees = (r: number): number => (r * 180) / Math.PI
    const plans: [string, pure.FallPlan][] = [
      ['back', pure.fallOf(MAN, { direction: [0, -1], cause: 'shove', energy: 0.7 })!],
      ['back, hard (flat)', pure.fallOf(MAN, { direction: [0, -1], cause: 'shove', energy: 1 })!],
      ['to the left', pure.fallOf(MAN, { direction: [1, 0], cause: 'shove', energy: 0.9 })!],
      ['to the right', pure.fallOf(MAN, { direction: [-1, 0], cause: 'shove', energy: 0.9 })!],
      ['from behind', pure.fallOf(MAN, { direction: [0, 1], cause: 'shove', energy: 1 }, undefined, 'complete')!],
      ['from behind, caught on the hands', pure.fallOf(MAN, { direction: [0, 1], cause: 'shove', energy: 0.9 }, undefined, 'partial')!],
    ]
    for (const [name, plan] of plans) {
      expect(plan.down, name).toMatch(/^shove_fall_/)
      const frames = framesOf(plan)
      const standing = jointAt(frames[0]!.posed, 'pelvis')[1]
      for (const f of frames) {
        if (jointAt(f.posed, 'pelvis')[1] < standing / 2) continue
        const knee = (side: 'L' | 'R'): number =>
          degrees(Math.acos(Math.min(1, dot(unit(sub(jointAt(f.posed, `knee${side}`), jointAt(f.posed, `hip${side}`))), unit(sub(jointAt(f.posed, `ankle${side}`), jointAt(f.posed, `knee${side}`)))))))
        if (Math.min(knee('L'), knee('R')) > 25) continue
        const across = unit(sub(jointAt(f.posed, 'shoulderL'), jointAt(f.posed, 'shoulderR')))
        for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
          const out = degrees(Math.asin(sign * dot(unit(sub(jointAt(f.posed, `elbow${side}`), jointAt(f.posed, `shoulder${side}`))), across)))
          expect(out, `${name}: the ${side} upper arm out at ${f.seconds.toFixed(2)} s`).toBeLessThan(30)
        }
      }
    }
  }, 120000)
})

describe('fall motion: a knockout to a side is limp', () => {
  it('while the pelvis is still over 30 cm the arms hang: no wrist more than 25 cm ahead of its shoulder nor over it (review, 2026-12-21: kneeling upright with the arms out ahead, an arm raised)', () => {
    for (const direction of [[1, -0.2], [-1, -0.2]] as const) {
      const plan = pure.fallOf(MAN, { direction, cause: 'knockout', energy: 1 })!
      expect(plan.down).toMatch(/^knockout_(left|right)$/)
      for (const f of framesOf(plan)) {
        if (jointAt(f.posed, 'pelvis')[1] < 0.3) continue
        for (const side of ['L', 'R'] as const) {
          const [wrist, shoulder] = [jointAt(f.posed, `wrist${side}`), jointAt(f.posed, `shoulder${side}`)]
          const at = `${plan.down}: the ${side} wrist at ${f.seconds.toFixed(2)} s`
          expect(wrist[2] - shoulder[2], `${at}, ahead`).toBeLessThan(0.25)
          expect(wrist[1] - shoulder[1], `${at}, up`).toBeLessThan(0)
        }
      }
    }
  }, 120000)
})
