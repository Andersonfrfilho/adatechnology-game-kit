import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/*
 * The kicks held to the numbers measured on motion capture (CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu; The 100STYLE Dataset - Ian Mason, CC BY 4.0; ACCAD Open Motion Project,
 * Ohio State, CC BY 3.0): time, height and reach of each kick, the speed of the foot, the knee armed to the extension and the way back, the pelvis over the foot the body stands on, the turn of
 * that foot in the roundhouse; then the fight around them: the target, the defence, the reaction and the sweep that takes a body down and the body getting up.
 */

const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const WOMAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.62, sex: 'female', age: 30, build: 1.2, muscularity: 'medium' }))
const BODIES = [
  ['man', MAN],
  ['woman', WOMAN],
] as const
const SIDES = ['R', 'L'] as const

type Measure = {
  duration: number
  contact: number
  /** The striking point's height at the contact, a share of the stature (metres for the sweep: `contactMetres`). */
  height: number
  contactMetres: number
  /** From the heel of the foot stood on to the tip of the kicking foot, across the floor, a share of the stature. */
  reach: number
  /** The fastest the toe tip (the striking point for the sweep) goes, m/s. */
  speed: number
  /** The farthest the pelvis goes from the foot stood on (its line from the ankle to the ball, across the floor) from the knee armed to the knee armed again, metres. */
  pelvisOff: number
  /** How far the foot stood on turns over the kick, degrees. */
  pivot: number
  /** The lowest the sole of the foot stood on goes under the floor and the lowest the kicking foot's joints go (metres). */
  supportSink: number
  kickingLowest: number
}

const measure = (skeleton: pure.Skeleton, id: string): Measure => {
  const kick = pure.kickOfClip(id)!
  const animation = pure.kickAnimationOf(skeleton, id)
  const compiled = pure.compileSequence(skeleton, animation)
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const point = pure.kickPointOf(skeleton, kick.kind, kick.side)
  const at = new Float64Array(3)
  const stands = kick.side === 'R' ? 'L' : 'R'
  const j = (name: string): number => skeleton.index.get(name)! * 3
  const ankle = j(`ankle${stands}`), toes = j(`toes${stands}`), tip = j(`toes${kick.side}`)
  const kAnkle = j(`ankle${kick.side}`), kKnee = j(`knee${kick.side}`)
  const yawOf = (): number => Math.atan2(posed.position[toes]! - posed.position[ankle]!, posed.position[toes + 2]! - posed.position[ankle + 2]!)
  const steps = 400
  let speed = 0, pelvisOff = 0, pivot = 0, supportSink = 0, kickingLowest = Infinity
  let previous: [number, number, number] | null = null
  samplePose(compiled, 0, pose)
  pure.poseSkeleton(skeleton, pose, posed)
  const yaw0 = yawOf()
  const chamber = keyOf(animation, 'strike').t
  const back = keyOf(animation, 'retraction').t
  for (let k = 0; k <= steps; k++) {
    const t = Math.min((animation.duration * k) / steps, animation.duration - 1e-6)
    samplePose(compiled, t, pose)
    pure.poseSkeleton(skeleton, pose, posed)
    pure.carriedPointOf(skeleton, posed, point, at)
    const now: [number, number, number] = kick.kind === 'sweep' ? [at[0]!, at[1]!, at[2]!] : [posed.end[tip]!, posed.end[tip + 1]!, posed.end[tip + 2]!]
    if (previous) speed = Math.max(speed, Math.hypot(now[0] - previous[0], now[1] - previous[1], now[2] - previous[2]) / (animation.duration / steps))
    previous = now
    pivot = Math.max(pivot, (Math.abs(yawOf() - yaw0) * 180) / Math.PI)
    supportSink = Math.min(supportSink, posed.position[ankle + 1]! - skeleton.reference[ankle + 1]!, posed.end[toes + 1]!)
    kickingLowest = Math.min(kickingLowest, posed.position[kAnkle + 1]!, posed.position[kKnee + 1]!)
    if (t >= chamber! && t <= back!) {
      // the pelvis from the foot stood on, seen from above: its distance from the foot's line, heel (the ankle) to the ball
      const ax = posed.position[ankle]!, az = posed.position[ankle + 2]!, bx = posed.position[toes]!, bz = posed.position[toes + 2]!
      const dx = bx - ax, dz = bz - az
      const u = Math.min(1, Math.max(0, ((posed.position[0]! - ax) * dx + (posed.position[2]! - az) * dz) / (dx * dx + dz * dz)))
      pelvisOff = Math.max(pelvisOff, Math.hypot(posed.position[0]! - ax - u * dx, posed.position[2]! - az - u * dz))
    }
  }
  const contact = keyOf(animation, 'contact').t
  samplePose(compiled, contact, pose)
  pure.poseSkeleton(skeleton, pose, posed)
  pure.carriedPointOf(skeleton, posed, point, at)
  const stature = skeleton.measures.stature
  const reach = Math.hypot(posed.end[tip]! - posed.position[ankle]!, posed.end[tip + 2]! - posed.position[ankle + 2]!) / stature
  return { duration: animation.duration, contact, height: at[1]! / stature, contactMetres: at[1]!, reach, speed, pelvisOff, pivot, supportSink, kickingLowest }
}
const samplePose = pure.samplePose
const keyOf = (animation: { readonly keys: readonly { readonly t: number; readonly label?: string }[] }, label: string): { readonly t: number } => animation.keys.find((key) => key.label === label)!

const CACHE = new Map<string, Measure>()
const measured = (name: string, skeleton: pure.Skeleton, id: string): Measure => {
  const key = `${name}:${id}`
  let m = CACHE.get(key)
  if (!m) CACHE.set(key, (m = measure(skeleton, id)))
  return m
}

describe('kick clips held to the motion capture', () => {
  const M = pure.KICK_MEASURED
  for (const [name, skeleton] of BODIES) {
    for (const side of SIDES) {
      it(`front kick, ${name}, leg ${side}: 0.47-0.65 s, the ball of the foot at 0.61-0.82 of the stature, reaching about 0.6, the toes at 10-13 m/s`, () => {
        const m = measured(name, skeleton, pure.kickClipId('front', side))
        expect(m.duration).toBeGreaterThanOrEqual(M.front.total[0])
        expect(m.duration).toBeLessThanOrEqual(M.front.total[1])
        expect(m.height).toBeGreaterThanOrEqual(M.front.footHeight[0])
        expect(m.height).toBeLessThanOrEqual(M.front.footHeight[1])
        expect(Math.abs(m.reach - M.front.reach)).toBeLessThanOrEqual(0.1)
        expect(m.speed).toBeGreaterThanOrEqual(M.front.toeSpeed[0])
        expect(m.speed).toBeLessThanOrEqual(M.front.toeSpeed[1])
      }, 60000)
      it(`side kick, ${name}, leg ${side}: about 0.8 s, the heel at about 0.74 of the stature`, () => {
        const m = measured(name, skeleton, pure.kickClipId('side', side))
        expect(Math.abs(m.duration - M.side.total)).toBeLessThanOrEqual(0.05)
        expect(Math.abs(m.height - M.side.footHeight)).toBeLessThanOrEqual(0.05)
      }, 60000)
      it(`roundhouse, ${name}, leg ${side}: 0.74-0.83 s, the instep at 0.71-0.91 of the stature`, () => {
        const m = measured(name, skeleton, pure.kickClipId('round', side))
        expect(m.duration).toBeGreaterThanOrEqual(M.round.total[0])
        expect(m.duration).toBeLessThanOrEqual(M.round.total[1])
        expect(m.height).toBeGreaterThanOrEqual(M.round.footHeight[0])
        expect(m.height).toBeLessThanOrEqual(M.round.footHeight[1])
      }, 60000)
      it(`sweep, ${name}, leg ${side}: the foot about 0.12 m over the floor, about 10.6 m/s (ACCAD G12)`, () => {
        const m = measured(name, skeleton, pure.kickClipId('sweep', side))
        expect(Math.abs(m.contactMetres - M.sweep.height)).toBeLessThanOrEqual(0.04)
        expect(m.speed).toBeGreaterThanOrEqual(M.sweep.speed * 0.75)
        expect(m.speed).toBeLessThanOrEqual(M.sweep.speed * 1.25)
      }, 60000)
    }
  }

  it('the rear-leg roundhouse turns the foot stood on 27 to 111 degrees', () => {
    for (const [name, skeleton] of BODIES) {
      const m = measured(name, skeleton, pure.kickClipId('round', 'R'))
      expect(m.pivot, name).toBeGreaterThanOrEqual(M.round.pivot[0])
      expect(m.pivot, name).toBeLessThanOrEqual(M.round.pivot[1])
    }
  }, 60000)

  it('every kick goes from the knee armed to its extension in about 0.1 s and back in 0.3 to 0.6 s', () => {
    for (const kind of pure.ALL_KICK_KINDS) {
      const plan = pure.KICK_PLAN[kind]
      expect(Math.abs(plan.extension - M.chamberToExtension), kind).toBeLessThanOrEqual(0.05)
      expect(plan.retraction, kind).toBeGreaterThanOrEqual(M.retraction[0])
      expect(plan.retraction, kind).toBeLessThanOrEqual(M.retraction[1])
      const animation = pure.kickAnimationOf(MAN, pure.kickClipId(kind, 'R'))
      expect(keyOf(animation, 'contact').t - keyOf(animation, 'strike').t, kind).toBeCloseTo(plan.extension, 6)
      expect(animation.duration - keyOf(animation, 'contact').t, kind).toBeCloseTo(plan.retraction, 6)
    }
  }, 60000)

  it('keeps the pelvis over the foot stood on, that foot on the floor and the kicking leg off it', () => {
    for (const [name, skeleton] of BODIES) {
      for (const kind of pure.ALL_KICK_KINDS) {
        for (const side of SIDES) {
          for (const lead of SIDES) {
            const id = pure.kickClipId(kind, side, lead)
            const m = measured(name, skeleton, id)
            expect(m.pelvisOff, `${name} ${id}`).toBeLessThanOrEqual(0.04)
            expect(m.supportSink, `${name} ${id}`).toBeGreaterThanOrEqual(-0.01)
            expect(m.kickingLowest, `${name} ${id}`).toBeGreaterThan(0.02)
          }
        }
      }
    }
  }, 120000)

  it('names the clips of both guards and both legs, and reads them back', () => {
    // six kinds (the four of the fight, the low kick and the stomp at a body on the floor), both legs, both guards
    expect(pure.KICK_CLIPS).toHaveLength(24)
    expect(pure.kickClipId('round', 'R')).toBe('kick_round_R')
    expect(pure.kickClipId('front', 'L', 'R')).toBe('kick_front_L_southpaw')
    expect(pure.kickOfClip('kick_side_L_southpaw')).toEqual({ kind: 'side', side: 'L', lead: 'R' })
    expect(pure.isKickClip('front_kick')).toBe(false)
    // the rear leg of the orthodox guard (left lead) is the right one; the lead leg of a southpaw is the right one
    expect(pure.kickLegOf('rear', 'L')).toBe('R')
    expect(pure.kickLegOf('lead', 'R')).toBe('R')
  })
})

describe('kicks in a fight', () => {
  it('goes for the trunk, the ribs with the roundhouse, the thigh looking down at it and the foot with the sweep', () => {
    expect(pure.kickTargetOf('front', false)).toBe('trunk')
    expect(pure.kickTargetOf('side', false)).toBe('trunk')
    expect(pure.kickTargetOf('round', false)).toBe('ribs')
    for (const kind of pure.KICK_KINDS) expect(pure.kickTargetOf(kind, true)).toBe('thigh')
    expect(pure.kickTargetOf('sweep', false)).toBe('foot')
    expect(pure.kickTargetOf('sweep', true)).toBe('foot')
    // the look read on the two bodies: from 1 m, eyes at 1.6, an adult's hips at 0.9 are under a look 40 degrees down, not under one 30 degrees down; a child's hips at 0.6 are under neither
    expect(pure.kickLooksLow(1.6, -40, 1, 0.9)).toBe(true)
    expect(pure.kickLooksLow(1.6, -30, 1, 0.9)).toBe(false)
    expect(pure.kickLooksLow(1.6, -40, 1, 0.6)).toBe(false)
    expect(pure.kickPlaceOf('ribs', pure.kickSideOn('R'))).toBe('ribsL')
    expect(pure.kickPlaceOf('thigh', -1)).toBe('thighR')
    expect(pure.kickTargetOfPlace('footL')).toBe('foot')
  })

  it('puts the target points on the opponent where they belong: the trunk ahead at the stomach, the ribs to the side, the thigh between hip and knee, the foot at the ankle', () => {
    const shell = pure.interaction.bodyShellOf(WOMAN)
    const posed = pure.createPosedSkeleton(WOMAN)
    const guard = pure.kickGuardPoseOf(WOMAN)
    pure.poseSkeleton(WOMAN, guard, posed)
    const out = new Float64Array(3)
    const p = posed.position
    const j = (name: string): number => WOMAN.index.get(name)! * 3
    pure.kickTargetPointOf(shell, posed, 'trunk', 0, out)
    // between the hips and the shoulders (the guard stands lower than the reference the height is read on)
    expect(out[1]).toBeGreaterThan(p[j('hipL') + 1]!)
    expect(out[1]).toBeLessThan(p[j('shoulderL') + 1]!)
    expect(out[2]).toBeGreaterThan(p[j('lumbar') + 2]!)
    pure.kickTargetPointOf(shell, posed, 'ribs', 1, out)
    expect(out[0]).toBeGreaterThan(p[j('lumbar')]! + 0.05)
    pure.kickTargetPointOf(shell, posed, 'thigh', -1, out)
    expect(out[1]).toBeLessThan(p[j('hipR') + 1]!)
    expect(out[1]).toBeGreaterThan(p[j('kneeR') + 1]!)
    pure.kickTargetPointOf(shell, posed, 'foot', 1, out)
    expect(out[1]).toBeCloseTo(p[j('ankleL') + 1]!, 6)
  })

  it('aims a kick: the striking point moves by the aim within the leg’s reach, and points past it', () => {
    const leg = pure.createKickLeg(MAN, 'R', 'front')
    const animation = pure.kickAnimationOf(MAN, 'kick_front_R')
    const pose = pure.createPose(MAN)
    pure.samplePose(pure.compileSequence(MAN, animation), keyOf(animation, 'contact').t, pose)
    const contact = Float64Array.from(leg.pointOf(pose))
    // lower (a shorter opponent's trunk): the hip and the knee take the ball of the foot there
    const aim = [contact[0]!, contact[1]! - 0.15, contact[2]!]
    const miss = leg.aim(pose, aim, 1, contact)
    expect(miss).toBeLessThan(0.02)
    expect(leg.point[1]).toBeCloseTo(aim[1]!, 1)
    // past the leg's reach it points there and stops short
    pure.samplePose(pure.compileSequence(MAN, animation), keyOf(animation, 'contact').t, pose)
    expect(leg.aim(pose, [contact[0]!, contact[1]!, contact[2]! + 1], 1, contact)).toBeGreaterThan(0.5)
    // nothing moves at no weight
    const before = Float64Array.from(pose)
    expect(leg.aim(pose, [9, 9, 9], 0, contact)).toBe(0)
    expect(Array.from(pose)).toEqual(Array.from(before))
  }, 30000)

  it('meets each kick with what fits it, and lets the share declared through', () => {
    expect(pure.kickDefencesOf('front', 'trunk')).toEqual(['check', 'back', 'forearm'])
    expect(pure.kickDefencesOf('round', 'thigh')).toContain('check')
    expect(pure.kickDefencesOf('round', 'ribs')).not.toContain('check')
    expect(pure.kickDefencesOf('sweep', 'foot')).toEqual(['lift', 'back'])
    // the defence is read from the kick, not drawn (`defence-read.ts`): the roll is only the body's failing
    expect(pure.kickDefenceOf('front', 'trunk', 0)).toBe('take')
    expect(pure.kickDefenceOf('front', 'trunk', pure.DEFENCE_READING.trained.error)).toBe('check')
    expect(pure.kickDefenceOf('front', 'trunk', 0.999)).toBe('check')
    expect(pure.kickDefenceOf('round', 'ribs', 0.999)).toBe('back')
    expect(pure.kickDefenceOf('sweep', 'foot', 0.5)).toBe('lift')
    // over many rolls only the answer and the taking turn up, and the share taken is the skill's error
    const seen = new Map<string, number>()
    for (let k = 0; k < 1000; k++) {
      const d = pure.kickDefenceOf('front', 'trunk', k / 1000, pure.DEFENCE_READING.untrained)
      seen.set(d, (seen.get(d) ?? 0) + 1)
    }
    expect([...seen.keys()].sort()).toEqual(['check', 'take'])
    expect(seen.get('take')! / 1000).toBeCloseTo(pure.KICK_TAKEN, 2)
  })

  it('checks with the shin raised and the foot off the floor, the pelvis over the other foot', () => {
    const pose = pure.kickCheckPoseOf(MAN, 'L', 'L', pure.createPose(MAN))
    const posed = pure.createPosedSkeleton(MAN)
    pure.poseSkeleton(MAN, pose, posed)
    const j = (name: string): number => MAN.index.get(name)! * 3
    const p = posed.position
    expect(p[j('ankleL') + 1]!).toBeGreaterThan(0.25)
    expect(p[j('kneeL') + 1]!).toBeGreaterThan(p[j('hipL') + 1]! - 0.2)
    expect(Math.hypot(p[0]! - p[j('ankleR')]!, p[2]! - p[j('ankleR') + 2]!)).toBeLessThan(0.12)
  }, 30000)

  it('folds a body kicked in the trunk more than a fist does, bends it over the ribs, gives the leg kicked in the thigh; the feet stay', () => {
    const layer = pure.createKickReactionLayer(MAN)
    const fist = pure.createBodyBlowLayer(MAN)
    const guard = pure.kickGuardPoseOf(MAN)
    const posed = pure.createPosedSkeleton(MAN)
    const slot = (name: string): number => {
      const [joint, axis] = name.split('.') as [string, string]
      return pure.poseSlot(MAN, joint, axis)
    }
    const j = (name: string): number => MAN.index.get(name)! * 3
    const feet = (pose: Float64Array, side: 'L' | 'R'): [number, number] => {
      pure.poseSkeleton(MAN, pose, posed)
      return [posed.position[j(`ankle${side}`)]!, posed.position[j(`ankle${side}`) + 2]!]
    }
    const kicked = Float64Array.from(guard)
    layer.lay(kicked, 'trunk', 1)
    const punched = Float64Array.from(guard)
    fist.lay(punched, 'stomach', 1)
    expect(kicked[slot('lumbar.flexion')]! - guard[slot('lumbar.flexion')]!).toBeGreaterThan(punched[slot('lumbar.flexion')]! - guard[slot('lumbar.flexion')]!)
    const ribs = Float64Array.from(guard)
    layer.lay(ribs, 'ribsL', 1)
    expect(ribs[slot('thoracic.lateralFlexion')]).not.toBeCloseTo(guard[slot('thoracic.lateralFlexion')]!, 1)
    const thigh = Float64Array.from(guard)
    layer.lay(thigh, 'thighL', 1)
    expect(thigh[slot('kneeL.flexion')]! - guard[slot('kneeL.flexion')]!).toBeGreaterThan(20)
    const [x0, z0] = feet(guard, 'R')
    const [x1, z1] = feet(thigh, 'R')
    expect(Math.hypot(x1 - x0, z1 - z0)).toBeLessThan(0.005)
    expect(pure.KICK_PUSH.trunk).toBeGreaterThan(pure.KICK_PUSH.ribs)
  })
})

describe('the sweep', () => {
  it('trips a body whose weight was off the swept foot or by luck, and takes down one that stood on it', () => {
    expect(pure.sweepOutcomeOf(0.2, 0.9)).toBe('trip')
    expect(pure.sweepOutcomeOf(0.8, 0.9)).toBe('fall')
    expect(pure.sweepOutcomeOf(0.8, pure.SWEEP_TRIP_LUCK / 2)).toBe('trip')
  })

  it('reads the weight on each foot from where the pelvis stands between them, and sweeps the loaded one', () => {
    const posed = pure.createPosedSkeleton(MAN)
    const pose = pure.kickGuardPoseOf(MAN)
    pure.poseSkeleton(MAN, pose, posed)
    const left = pure.weightOnFootOf(MAN, posed, 'L')
    expect(left + pure.weightOnFootOf(MAN, posed, 'R')).toBeCloseTo(1, 6)
    // standing on one foot in its kick, all the weight is on it
    const kick = pure.kickAnimationOf(MAN, 'kick_front_R')
    pure.samplePose(pure.compileSequence(MAN, kick), keyOf(kick, 'contact').t, pose)
    pure.poseSkeleton(MAN, pose, posed)
    expect(pure.weightOnFootOf(MAN, posed, 'L')).toBeGreaterThan(0.85)
    expect(pure.sweptFootOf(MAN, posed, 'R')).toBe('L')
  }, 30000)

  it('takes a swept body down through the generic fall: the pelvis under 45% of the stature in about 0.27 s (CMU 90_17, 90_18), then up again', () => {
    const plan = pure.fallOf(WOMAN, { direction: [0, -1], cause: 'sweep', energy: 1 }, undefined, 'complete')!
    // swept from in front (thrown back): the feet go out ahead and it drops on its back (owner, 2026-12-21: never the lie-down)
    expect(plan).toMatchObject({ down: pure.SWEEP_CLIPS.back.down, up: pure.SWEEP_CLIPS.back.up, lie: pure.FALL_LIE })
    expect(plan.rate).toBeGreaterThan(1)
    const fall = pure.FALL_MEASURED
    expect(pure.KICK_MEASURED.fall).toBe(fall)
    const stature = WOMAN.measures.stature
    // as the fall plays (`fallMotionOf`: the joints in sequence, the descent accelerating), the pelvis is under 45% of the stature at the measured time and not long before it
    expect(pure.fallPelvisHeightAt(WOMAN, plan, fall.within + 0.01)).toBeLessThan(fall.pelvisBelow * stature)
    expect(pure.fallPelvisHeightAt(WOMAN, plan, fall.within - 0.05)).toBeGreaterThan(fall.pelvisBelow * stature)
    // it gets up: the getting up ends standing, the pelvis back at its height
    const up = pure.ground.groundAnimationsOf(WOMAN).find((a) => a.id === plan.up)!
    const standing = pure.createPosedSkeleton(WOMAN)
    pure.poseSkeleton(WOMAN, pure.createPose(WOMAN), standing)
    const pelvis = standing.position[WOMAN.index.get('pelvis')! * 3 + 1]!
    expect(pure.groundPelvisHeightAt(WOMAN, plan.up, 0)).toBeLessThan(0.3 * stature)
    expect(pure.groundPelvisHeightAt(WOMAN, plan.up, up.duration - 1e-3)).toBeGreaterThan(0.9 * pelvis)
  }, 120000)

  it('keeps one contract for every fall and stagger: the sweep, the knockout, the shove, the bump and the kick in the groin are made (a knockout never staggers)', () => {
    expect(pure.FALL_CAUSES_MADE).toEqual(['sweep', 'knockout', 'shove', 'bump', 'groin'])
    // a bump answers by its energy as a shove does: a hard one falls and does not stumble, a weaker one stumbles and does not fall
    expect(pure.fallOf(MAN, { direction: [0, -1], cause: 'bump', energy: 1 })).not.toBeNull()
    expect(pure.staggerOf({ direction: [0, -1], cause: 'bump', energy: 1 })).toBeNull()
    expect(pure.fallOf(MAN, { direction: [0, -1], cause: 'bump', energy: 0.2 })).toBeNull()
    expect(pure.staggerOf({ direction: [0, -1], cause: 'bump', energy: 0.2 })).not.toBeNull()
    // a shove answers by its energy: a weak one a stumble and no fall, a strong one a fall and no stumble
    expect(pure.fallOf(MAN, { direction: [0, -1], cause: 'shove', energy: 0.2 })).toBeNull()
    expect(pure.staggerOf({ direction: [0, -1], cause: 'shove', energy: 0.2 })).not.toBeNull()
    expect(pure.fallOf(MAN, { direction: [0, -1], cause: 'shove', energy: 1 })).not.toBeNull()
    expect(pure.staggerOf({ direction: [0, -1], cause: 'shove', energy: 1 })).toBeNull()
    expect(pure.staggerOf({ direction: [0, -1], cause: 'knockout', energy: 0.2 })).toBeNull()
    const stagger = pure.staggerOf({ direction: [1, 0], cause: 'sweep', energy: 0.5 })!
    expect(stagger.leg).toBe('R')
    expect(pure.staggerOf({ direction: [1, 0], cause: 'sweep', energy: 0.5 }, 'L')!.leg).toBe('L')
    expect(stagger.seconds).toBeGreaterThan(0)
    // the trip of a sweep laid by the kick reaction is this stagger
    expect(pure.KICK_LEG_REACTION.foot.hit).toEqual(stagger.hit)
  })
})
