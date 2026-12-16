import { describe, expect, it } from 'vitest'

import { ANIMATION_CATEGORIES, bodyAnimationsOf } from '../src/skeleton/animation-catalogue'
import { DEMO_SEQUENCES, compileSequence, sampleSequence } from '../src/skeleton/demo-sequences'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, clampedNames, createPose, createPosedSkeleton, lowestSupport, poseSkeleton, poseSlot } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'

/**
 * The crouched walk and run (owner, 2026-12-15): the walk's and the run's own generator (`cycle`) with the legs lowered and moved forward by `crouchLegs`, the stance legs of the walk planted by `plantStance`. Read
 * on the bodies at the ends of the range the gaits have to cover. What a crouched gait is (Steele KM, van der Krogt MM, Schwartz MH, Delp SL, J Biomech 2012;45(15):2564-2569, doi:10.1016/j.jbiomech.2012.07.028):
 * the knee flexed through the whole stance (15 to 30 degrees at the least in a mild crouch, 30 to 50 in a moderate one) and the ankle dorsiflexed over 5 degrees; the walk's timing and pelvis path are
 * Perry & Burnfield's (2010), as `skeleton-gait-cycle.test.ts` reads them for the upright walk. Pins the planting: while the foot is flat the ankle goes back at one speed, the same for both feet (a planted foot
 * does not slide); the run has no stance phase of its own (it stands on whichever foot is lower, as the upright run does), so it is held to the upright run's own creep.
 */
const BODIES: readonly [string, Skeleton][] = [
  ['man', buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))],
  ['woman', buildSkeleton(bodyMeasuresOf({ stature: 1.63, sex: 'female', age: 30 }))],
  ['child', buildSkeleton(bodyMeasuresOf({ stature: 1.17, sex: 'male', age: 6 }))],
  ['elder', buildSkeleton(bodyMeasuresOf({ stature: 1.68, sex: 'female', age: 75 }))],
  ['tall', buildSkeleton(bodyMeasuresOf({ stature: 1.9, sex: 'male', age: 30 }))],
  ['heavy', buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1.35 }))],
]
const FRAMES = 600
/** A sole on the floor within this, metres. */
const CONTACT = 0.0005
const sequenceOf = (id: string) => DEMO_SEQUENCES.find((s) => s.id === id)!

type Frame = { readonly pelvisY: number; readonly left: number; readonly right: number; readonly ankleZ: readonly [number, number]; readonly flat: readonly [boolean, boolean]; readonly pose: Float64Array; readonly clamped: string[] }
/** One cycle of a gait on a body at `FRAMES` samples, every frame stood on the floor. */
const trace = (skeleton: Skeleton, id: string): { readonly frames: Frame[]; readonly seconds: number } => {
  const sequence = sequenceOf(id)
  const compiled = compileSequence(skeleton, sequence)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const pelvis = skeleton.index.get('pelvis')!
  const ankles = [skeleton.index.get('ankleL')!, skeleton.index.get('ankleR')!] as const
  const frames: Frame[] = []
  for (let f = 0; f < FRAMES; f++) {
    sampleSequence(compiled, (f / FRAMES) * sequence.duration, pose)
    poseSkeleton(skeleton, pose, posed)
    const left = lowestSupport(skeleton, posed, 'L')
    const right = lowestSupport(skeleton, posed, 'R')
    const z = (side: 0 | 1): number => posed.position[ankles[side] * 3 + 2]! - posed.position[pelvis * 3 + 2]!
    frames.push({ pelvisY: posed.position[pelvis * 3 + 1]!, left, right, ankleZ: [z(0), z(1)], flat: [left < CONTACT && heelAndBallDown(skeleton, posed, 'L'), right < CONTACT && heelAndBallDown(skeleton, posed, 'R')], pose: Float64Array.from(pose), clamped: clampedNames(skeleton, posed) })
  }
  return { frames, seconds: sequence.duration }
}

/** The foot is flat when the heel and the ball are both on the floor (the toes' extension aside): its ankle is the planted point. Read from the ankle's height over the floor (the shank's end at the foot's height). */
const heelAndBallDown = (skeleton: Skeleton, posed: ReturnType<typeof createPosedSkeleton>, side: 'L' | 'R'): boolean => {
  const ankle = skeleton.index.get(`ankle${side}`)!
  const toes = skeleton.index.get(`toes${side}`)!
  // the foot flat: the ankle and the toes' joint at the same height over the floor within 4 mm of their standing difference
  const rise = posed.position[ankle * 3 + 1]! - posed.position[toes * 3 + 1]!
  const standing = skeleton.reference[ankle * 3 + 1]! - skeleton.reference[toes * 3 + 1]!
  return Math.abs(rise - standing) < 0.004
}

/** The longest run of consecutive frames (wrapping) where `on` holds, as index lists. */
const runsOf = (on: readonly boolean[]): number[][] => {
  const n = on.length
  const start = on.findIndex((v) => !v)
  if (start < 0) return [Array.from(on, (_, i) => i)]
  const runs: number[][] = []
  let run: number[] = []
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n
    if (on[i]) run.push(i)
    else if (run.length > 0) {
      runs.push(run)
      run = []
    }
  }
  return runs
}

/** The speed (metres per second, backward negative) of the straight line best fitting `z` over the frames `run`, and the largest miss of the frames from it. */
const fit = (zs: readonly number[], run: readonly number[], seconds: number): { speed: number; miss: number } => {
  const dt = seconds / FRAMES
  const n = run.length
  const t = run.map((_, k) => k * dt)
  const z = run.map((i) => zs[i]!)
  const mt = t.reduce((a, b) => a + b, 0) / n
  const mz = z.reduce((a, b) => a + b, 0) / n
  let sxx = 0
  let sxy = 0
  for (let k = 0; k < n; k++) {
    sxx += (t[k]! - mt) ** 2
    sxy += (t[k]! - mt) * (z[k]! - mz)
  }
  const speed = sxy / sxx
  return { speed, miss: Math.max(...z.map((v, k) => Math.abs(v - (mz + speed * (t[k]! - mt))))) }
}

/** How far the ankle creeps forward in the pelvis' frame while the sole is on the floor, the worst of a contact, metres (a planted foot goes back, a sliding one forward). */
const creepOf = (frames: readonly Frame[]): number => {
  let worst = 0
  for (const side of [0, 1] as const) {
    const on = frames.map((f) => (side === 0 ? f.left : f.right) < 0.003)
    for (const run of runsOf(on)) {
      let creep = 0
      for (let k = 1; k < run.length; k++) creep += Math.max(0, frames[run[k]!]!.ankleZ[side] - frames[run[k - 1]!]!.ankleZ[side])
      worst = Math.max(worst, creep)
    }
  }
  return worst
}

describe('the crouched gaits in the catalogue', () => {
  it('are locomotion, named in English and Portuguese, and say where the pattern comes from', () => {
    const [, skeleton] = BODIES[0]!
    const animations = bodyAnimationsOf(skeleton)
    for (const id of ['crouch_walk', 'crouch_run']) {
      const animation = animations.find((a) => a.id === id)!
      expect(animation.category, id).toBe('locomotion')
      expect(animation.name.en.trim(), id).not.toBe('')
      expect(animation.name['pt-BR'].trim(), id).not.toBe('')
      expect(animation.source, id).toContain('doi:10.1016/j.jbiomech.2012.07.028')
      expect(animation.loop, id).toBe(true)
    }
    expect(ANIMATION_CATEGORIES.locomotion['pt-BR']).toBe('Locomoção')
  })
})

describe.each(BODIES)('the crouched gaits of the %s', (_name, skeleton) => {
  const hip = skeleton.measures.hipHeight
  const walk = trace(skeleton, 'walk')
  const run = trace(skeleton, 'run')
  const crouchWalk = trace(skeleton, 'crouch_walk')
  const crouchRun = trace(skeleton, 'crouch_run')
  const top = (t: { frames: readonly Frame[] }): number => Math.max(...t.frames.map((f) => f.pelvisY))
  const kneeL = poseSlot(skeleton, 'kneeL', 'flexion')
  const kneeR = poseSlot(skeleton, 'kneeR', 'flexion')
  const ankleL = poseSlot(skeleton, 'ankleL', 'dorsiflexion')

  it.each([['crouch_walk', crouchWalk], ['crouch_run', crouchRun]] as const)('%s: every joint inside its range in every frame', (_id, gait) => {
    expect([...new Set(gait.frames.flatMap((f) => f.clamped))]).toEqual([])
  })

  it('the pelvis runs lower than the upright gait: 15% of the hip height in the walk, 10% in the run (the same body, the same cycle)', () => {
    expect((top(walk) - top(crouchWalk)) / hip, 'walk').toBeGreaterThan(0.15)
    expect((top(run) - top(crouchRun)) / hip, 'run').toBeGreaterThan(0.1)
  })

  it('the knee stays flexed through every stance (30 degrees at least, the moderate crouch of Steele et al. 2012) and the ankle goes over 5 degrees of dorsiflexion', () => {
    for (const [id, gait] of [['walk', crouchWalk], ['run', crouchRun]] as const) {
      let least = Infinity
      let ankle = -Infinity
      gait.frames.forEach((f) => {
        if (f.left < 0.003) {
          least = Math.min(least, f.pose[kneeL]!)
          ankle = Math.max(ankle, f.pose[ankleL]!)
        }
        if (f.right < 0.003) least = Math.min(least, f.pose[kneeR]!)
      })
      expect(least, `${id}: least knee flexion with the sole on the floor, degrees`).toBeGreaterThan(30)
      expect(ankle, `${id}: most ankle dorsiflexion in the stance, degrees`).toBeGreaterThan(5)
    }
  })

  it('bends the trunk forward (the pelvis, the lumbar and the thoracic spine together, 20 degrees at least) with the gaze level (the neck extended against it)', () => {
    const lean = (f: Frame): number => f.pose[poseSlot(skeleton, 'pelvis', 'flexion')]! + f.pose[poseSlot(skeleton, 'lumbar', 'flexion')]! + f.pose[poseSlot(skeleton, 'thoracic', 'flexion')]!
    for (const gait of [crouchWalk, crouchRun]) {
      const least = Math.min(...gait.frames.map(lean))
      expect(least, 'least forward bend of the trunk, degrees').toBeGreaterThan(20)
      expect(Math.max(...gait.frames.map((f) => f.pose[poseSlot(skeleton, 'neck', 'flexion')]!)), 'the neck never flexes with the trunk').toBeLessThan(0)
    }
  })

  it('walks with a foot on the floor in every frame, both for about a fifth of the stride, and the swing foot clear of it', () => {
    for (const f of crouchWalk.frames) expect(Math.min(f.left, f.right), 'height of the lower sole, metres').toBeLessThan(CONTACT)
    const both = crouchWalk.frames.filter((f) => f.left < CONTACT && f.right < CONTACT).length / FRAMES
    expect(both, 'share of the stride with both feet down').toBeGreaterThan(0.12)
    expect(both, 'share of the stride with both feet down').toBeLessThan(0.3)
    let least = Infinity
    crouchWalk.frames.forEach((f, i) => {
      const phase = i / FRAMES
      if (phase >= 0.75 && phase <= 0.85) least = Math.min(least, f.left)
    })
    expect(least / hip, 'least height of the swing foot, share of the hip height').toBeGreaterThan(0.01)
  })

  it('plants the foot: while it is flat the ankle goes back in one straight line (a few millimetres off it), at the same speed for both feet, and it never creeps forward more than 3 cm beyond the upright walk (6 cm at the most)', () => {
    const speeds: number[] = []
    for (const side of [0, 1] as const) {
      const flat = crouchWalk.frames.map((f) => f.flat[side])
      const runs = runsOf(flat).filter((r) => r.length >= 10)
      expect(runs.length, `flat-foot phases of foot ${side}`).toBe(1)
      const zs = crouchWalk.frames.map((f) => f.ankleZ[side])
      const { speed, miss } = fit(zs, runs[0]!, crouchWalk.seconds)
      expect(miss, `foot ${side}: largest miss of the ankle from a straight line while flat, metres`).toBeLessThan(0.008)
      expect(speed, `foot ${side}: ankle speed while flat, m/s (backward is negative)`).toBeLessThan(-0.15)
      speeds.push(speed)
    }
    expect(Math.abs(speeds[0]! - speeds[1]!) / Math.abs(speeds[0]!), 'the two feet go back at the same speed').toBeLessThan(0.03)
    expect(creepOf(crouchWalk.frames), 'forward creep of a planted foot, metres').toBeLessThan(Math.min(creepOf(walk.frames) + 0.03, 0.06))
  })

  it('the run: no worse than the upright run in the creep of the foot on the floor', () => {
    expect(creepOf(crouchRun.frames), 'metres').toBeLessThan(creepOf(run.frames) + 0.02)
  })

  it('both gaits loop: no step in the speed of any joint where the last frame goes into the first', () => {
    for (const id of ['crouch_walk', 'crouch_run']) {
      const sequence = sequenceOf(id)
      const compiled = compileSequence(skeleton, sequence)
      const a = createPose(skeleton)
      const b = createPose(skeleton)
      const c = createPose(skeleton)
      const delta = 1e-6
      sampleSequence(compiled, sequence.duration - delta, a)
      sampleSequence(compiled, 0, b)
      sampleSequence(compiled, delta, c)
      let worst = 0
      for (let k = 0; k < a.length; k++) worst = Math.max(worst, Math.abs((c[k]! - b[k]!) / delta - (b[k]! - a[k]!) / delta))
      expect(worst, `${id}: step in the speed of a joint at the seam, degrees per second`).toBeLessThan(1)
    }
  })
})
