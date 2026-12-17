import { describe, expect, it } from 'vitest'

import { ANTHROPOMETRY_REFERENCE } from '../src/body/anthropometry'
import { ANIMATION_CATEGORIES, bodyAnimationsOf } from '../src/skeleton/animation-catalogue'
import { DEMO_SEQUENCES, compileSequence, sampleSequence, standOf } from '../src/skeleton/demo-sequences'
import { bmiFloorOf, bodyMeasuresOf, buildOfBmi } from '../src/skeleton/measures'
import type { BodyMeasuresInput } from '../src/skeleton/measures'
import { buildSkeleton, clampedNames, createPose, createPosedSkeleton, lowestSupport, poseSkeleton, poseSlot } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'

/**
 * The moves of the locomotion category that play once (owner, 2026-12-17): `stand_to_crouch` ("Agachar") and `crouch_to_stand` ("Levantar"), which chain with the standing rest pose and with `crouch_idle`;
 * `jump` ("Pular"), `jump_forward` ("Pular à frente") and `land` ("Cair / aterrissar"), whose flight is ballistic. The numbers are the owner's design targets, not measured data; the flight is physics (the pelvis falls at
 * 9.81 m/s^2). Read on the child and on the adults of the grid the mannequin room shows (thin, average, full and strong of each sex, the short and the tall). The thresholds are the targets; none is loosened to
 * make a move pass.
 */
const G = 9.81
const MEDIAN = ANTHROPOMETRY_REFERENCE.body.referenceStatureMm
const adult = (sex: 'male' | 'female', extra: Partial<BodyMeasuresInput> = {}): BodyMeasuresInput => ({ stature: MEDIAN[sex] / 1000, sex, age: 30, ...extra })
const BODIES: readonly (readonly [string, BodyMeasuresInput])[] = [
  ['child', { stature: 1.17, sex: 'male', age: 6 }],
  ...(['female', 'male'] as const).flatMap((sex): (readonly [string, BodyMeasuresInput])[] => [
    [`thin_${sex[0]}`, adult(sex, { build: buildOfBmi(bmiFloorOf(sex), sex) })],
    [`average_${sex[0]}`, adult(sex)],
    [`full_${sex[0]}`, adult(sex, { build: buildOfBmi(ANTHROPOMETRY_REFERENCE.body.bmi.classCentres[sex][3]!, sex) })],
    [`strong_${sex[0]}`, adult(sex, { muscularity: 'strong' })],
  ]),
  ['short_f', adult('female', { stature: ANTHROPOMETRY_REFERENCE.body.variants.statureMm.female.p5 / 1000 })],
  ['tall_m', adult('male', { stature: ANTHROPOMETRY_REFERENCE.body.variants.statureMm.male.p95 / 1000 })],
]
const MOVES = ['stand_to_crouch', 'crouch_to_stand', 'jump', 'jump_forward', 'land'] as const
type Move = (typeof MOVES)[number]
const sequenceOf = (id: string) => DEMO_SEQUENCES.find((s) => s.id === id)!
/** A sole counts as on the floor within this, metres. */
const CONTACT = 0.003

type Frame = {
  readonly t: number
  readonly pelvisY: number
  readonly pelvisZ: number
  readonly low: number
  readonly lowL: number
  readonly lowR: number
  /** The toes joints' (the balls of the feet) world z, mean of the two, and the ankles'. */
  readonly ballZ: number
  readonly ankleZ: number
  /** Trunk, neck and head flexions summed: + is the head looking down. */
  readonly pitch: number
  readonly shoulder: number
  readonly knee: number
}
type Reading = { readonly frames: readonly Frame[]; readonly clamped: string[]; readonly compiledClamped: string[]; readonly frameAt: (t: number) => Frame }

const SAMPLES = 420
const read = (skeleton: Skeleton, id: string): Reading => {
  const sequence = sequenceOf(id)
  const compiled = compileSequence(skeleton, sequence)
  const stand = standOf(sequence)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const index = (joint: string): number => skeleton.index.get(joint)!
  const [pelvis, toesL, toesR, ankleL, ankleR] = [index('pelvis'), index('toesL'), index('toesR'), index('ankleL'), index('ankleR')] as const
  const slots = ['pelvis', 'lumbar', 'thoracic', 'neck', 'head'].map((joint) => poseSlot(skeleton, joint, 'flexion'))
  const [shoulderSlot, kneeL, kneeR] = [poseSlot(skeleton, 'shoulderL', 'flexion'), poseSlot(skeleton, 'kneeL', 'flexion'), poseSlot(skeleton, 'kneeR', 'flexion')] as const
  const clamped = new Set<string>()
  const compiledClamped = new Set<string>()
  const frame = (t: number): Frame => {
    sampleSequence(compiled, t, pose)
    poseSkeleton(skeleton, pose, posed, stand)
    clampedNames(skeleton, posed).forEach((name) => clamped.add(name))
    const [lowL, lowR] = [lowestSupport(skeleton, posed, 'L'), lowestSupport(skeleton, posed, 'R')] as const
    return {
      t,
      pelvisY: posed.position[pelvis * 3 + 1]!,
      pelvisZ: posed.position[pelvis * 3 + 2]!,
      low: Math.min(lowL, lowR),
      lowL,
      lowR,
      ballZ: (posed.position[toesL * 3 + 2]! + posed.position[toesR * 3 + 2]!) / 2,
      ankleZ: (posed.position[ankleL * 3 + 2]! + posed.position[ankleR * 3 + 2]!) / 2,
      pitch: slots.reduce((sum, slot) => sum + pose[slot]!, 0),
      shoulder: pose[shoulderSlot]!,
      knee: Math.max(pose[kneeL]!, pose[kneeR]!),
    }
  }
  // the dense keys' own poses too: a key that is clamped is clamped whatever the curve does between
  compiled.poses.forEach((keyed) => {
    poseSkeleton(skeleton, keyed, posed, stand)
    clampedNames(skeleton, posed).forEach((name) => compiledClamped.add(name))
  })
  const frames = Array.from({ length: SAMPLES + 1 }, (_, i) => frame((i / SAMPLES) * (sequence.duration - 1e-6)))
  return { frames, clamped: [...clamped], compiledClamped: [...compiledClamped], frameAt: frame }
}

/** The angles (pose slots from 3) of the first and the last key of a sequence for a body, and the root. */
const endsOf = (skeleton: Skeleton, id: string): { first: Float64Array; last: Float64Array } => {
  const { poses } = compileSequence(skeleton, sequenceOf(id))
  return { first: poses[0]!, last: poses[poses.length - 1]! }
}
/** Least-squares parabola `y = a t^2 + b t + c` through the samples (t centred on its mean): the fall it has (`-2a`, m/s^2) and the worst distance of a sample from it, metres. */
const parabolaOf = (samples: readonly (readonly [number, number])[]): { fall: number; residual: number } => {
  const mean = samples.reduce((sum, [t]) => sum + t, 0) / samples.length
  const sums = [0, 0, 0, 0, 0]
  const moments = [0, 0, 0]
  for (const [t0, y] of samples) {
    const t = t0 - mean
    for (let p = 0; p < 5; p++) sums[p] = sums[p]! + t ** p
    for (let p = 0; p < 3; p++) moments[p] = moments[p]! + y * t ** p
  }
  // normal equations for [c, b, a]
  const m = [
    [sums[0]!, sums[1]!, sums[2]!],
    [sums[1]!, sums[2]!, sums[3]!],
    [sums[2]!, sums[3]!, sums[4]!],
  ]
  const det3 = (r: number[][]): number => r[0]![0]! * (r[1]![1]! * r[2]![2]! - r[1]![2]! * r[2]![1]!) - r[0]![1]! * (r[1]![0]! * r[2]![2]! - r[1]![2]! * r[2]![0]!) + r[0]![2]! * (r[1]![0]! * r[2]![1]! - r[1]![1]! * r[2]![0]!)
  const solve = (column: number): number => det3(m.map((row, r) => row.map((v, c) => (c === column ? moments[r]! : v)))) / det3(m)
  const [c, b, a] = [solve(0), solve(1), solve(2)] as const
  return { fall: -2 * a, residual: Math.max(...samples.map(([t0, y]) => Math.abs(y - (a * (t0 - mean) ** 2 + b * (t0 - mean) + c)))) }
}
const angleGap = (a: Float64Array, b: Float64Array): number => {
  let worst = 0
  for (let k = 3; k < a.length; k++) worst = Math.max(worst, Math.abs(a[k]! - b[k]!))
  return worst
}

describe('the moves in the catalogue', () => {
  it('are locomotion animations that play once, named in English and Portuguese', () => {
    const animations = bodyAnimationsOf(buildSkeleton(bodyMeasuresOf(BODIES[3]![1])))
    const names: Record<Move, string> = { stand_to_crouch: 'Agachar', crouch_to_stand: 'Levantar', jump: 'Pular', jump_forward: 'Pular à frente', land: 'Cair / aterrissar' }
    for (const id of MOVES) {
      const animation = animations.find((a) => a.id === id)
      expect(animation, id).toBeDefined()
      expect(animation!.category, id).toBe('locomotion')
      expect(animation!.name.en.trim(), id).not.toBe('')
      expect(animation!.name['pt-BR'], id).toBe(names[id])
      expect(animation!.loop, id).toBe(false)
    }
    expect(ANIMATION_CATEGORIES.locomotion['pt-BR']).toBe('Locomoção')
  })

  it('last as long as the owner asked: 1.0 s down and 1.1 s up (a deep squat is slower than the 0.8 and 0.9 s of the crouch it replaced), a flight of 0.6 s in the jumps', () => {
    expect(sequenceOf('stand_to_crouch').duration).toBeCloseTo(1.0, 6)
    expect(sequenceOf('crouch_to_stand').duration).toBeCloseTo(1.1, 6)
    for (const id of ['jump', 'jump_forward']) {
      const { flight } = sequenceOf(id).motion!
      expect(flight!.touchdown - flight!.takeoff, id).toBeCloseTo(0.6, 6)
    }
  })
})

describe.each(BODIES)('the moves of the %s', (name, measures) => {
  const skeleton = buildSkeleton(bodyMeasuresOf(measures))
  const hip = skeleton.measures.hipHeight
  const readings = Object.fromEntries(MOVES.map((id) => [id, read(skeleton, id)])) as Record<Move, Reading>
  /** The frame at exactly `t` seconds. */
  const at = (id: Move, t: number): Frame => readings[id].frameAt(t)
  /** The first frame at or after `from` where `test` holds. */
  const firstFrame = (id: Move, from: number, test: (frame: Frame) => boolean): Frame => readings[id].frames.find((f) => f.t >= from && test(f))!
  const rest = createPose(skeleton)

  it.each(MOVES)('%s: no joint clamped (in the keys or between them), no sole under the floor in any frame, the head looks ahead (trunk, neck and head sum to within 8 degrees of horizontal)', (id) => {
    const reading = readings[id]
    expect(reading.compiledClamped, 'clamped in the keys').toEqual([])
    expect(reading.clamped, 'clamped in the frames').toEqual([])
    expect(Math.min(...reading.frames.map((f) => f.low)), 'lowest sole over the floor, metres').toBeGreaterThanOrEqual(-1e-9)
    expect(Math.min(...reading.frames.map((f) => f.pitch)), 'least head pitch, degrees').toBeGreaterThanOrEqual(-8)
    expect(Math.max(...reading.frames.map((f) => f.pitch)), 'most head pitch, degrees').toBeLessThanOrEqual(8)
  })

  it('the moves chain: rest -> stand_to_crouch -> crouch_idle -> crouch_to_stand -> rest join with every joint angle within 1e-6 degrees', () => {
    const down = endsOf(skeleton, 'stand_to_crouch')
    const up = endsOf(skeleton, 'crouch_to_stand')
    const idle = endsOf(skeleton, 'crouch_idle')
    expect(angleGap(rest, down.first), 'rest to the first key of stand_to_crouch').toBeLessThan(1e-6)
    expect(angleGap(down.last, idle.first), 'end of stand_to_crouch to the first key of crouch_idle').toBeLessThan(1e-6)
    expect(angleGap(idle.last, up.first), 'end of crouch_idle to the first key of crouch_to_stand').toBeLessThan(1e-6)
    expect(angleGap(up.last, rest), 'end of crouch_to_stand to rest').toBeLessThan(1e-6)
    // the jumps and the landing end at rest, the jumps start from it
    for (const id of ['jump', 'jump_forward'] as const) expect(angleGap(endsOf(skeleton, id).first, rest), `${id} starts at rest`).toBeLessThan(1e-6)
    for (const id of ['jump', 'jump_forward', 'land'] as const) expect(angleGap(endsOf(skeleton, id).last, rest), `${id} ends at rest`).toBeLessThan(1e-6)
    // the root differs only by where the feet are held: the crouch puts the pelvis back over the feet, so the pose is the same in the pelvis' frame
    const posed = [createPosedSkeleton(skeleton), createPosedSkeleton(skeleton)] as const
    const pelvis = skeleton.index.get('pelvis')!
    const ankleL = skeleton.index.get('ankleL')!
    poseSkeleton(skeleton, down.last, posed[0])
    poseSkeleton(skeleton, idle.first, posed[1])
    for (const k of [1, 2]) expect(Math.abs(posed[0].position[ankleL * 3 + k]! - posed[0].position[pelvis * 3 + k]! - (posed[1].position[ankleL * 3 + k]! - posed[1].position[pelvis * 3 + k]!))).toBeLessThan(1e-6)
    expect(Math.abs(down.last[1]!), 'no lift at the end of the crouch').toBeLessThan(1e-9)
  })

  describe.each(['stand_to_crouch', 'crouch_to_stand'] as const)('%s', (id) => {
    const reading = readings[id]
    const down = id === 'stand_to_crouch'
    const frames = reading.frames
    it('the pelvis goes monotonically from 100% to about 50% of the standing height (the owner reference deep squat, 48 to 54%), or back, the feet flat on the floor and planted', () => {
      const ratios = frames.map((f) => f.pelvisY / hip)
      const [from, to] = down ? [ratios[0]!, ratios[ratios.length - 1]!] : [ratios[ratios.length - 1]!, ratios[0]!]
      expect(from, 'standing').toBeGreaterThan(0.995)
      expect(to, 'crouched').toBeGreaterThan(0.48)
      expect(to, 'crouched').toBeLessThan(0.54)
      for (let i = 1; i < ratios.length; i++) {
        const step = ratios[i]! - ratios[i - 1]!
        // a step against the direction of 1e-4 of the hip height (0.1 mm) is the interpolation of the knee, which has the square root of the pelvis' drop for its angle near a straight leg
        expect(down ? step : -step, `pelvis height step at ${frames[i]!.t.toFixed(3)} s`).toBeLessThanOrEqual(1e-4)
      }
      expect(Math.max(...frames.map((f) => Math.max(f.lowL, f.lowR))), 'highest sole over the floor, metres').toBeLessThan(0.01)
      const ball = frames.map((f) => f.ballZ)
      expect(Math.max(...ball) - Math.min(...ball), 'the feet slide, metres').toBeLessThan(0.02)
    })

    it('the hips go back over the feet, the trunk leans over them and the head stays level', () => {
      const end = down ? frames[frames.length - 1]! : frames[0]!
      expect((end.ankleZ - end.pelvisZ) / hip, 'ankles in front of the pelvis at the crouch, share of the hip height').toBeGreaterThan(0.2)
      const middle = frames[Math.round(frames.length / 2)]!
      const start = down ? frames[0]! : frames[frames.length - 1]!
      expect(Math.abs(middle.ankleZ - middle.pelvisZ), 'hips already back half way').toBeGreaterThan(Math.abs(start.ankleZ - start.pelvisZ) + 0.05)
      expect(Math.max(...frames.map((f) => Math.abs(f.pitch))), 'head pitch, degrees').toBeLessThanOrEqual(8)
    })
  })

  describe.each(['jump', 'jump_forward'] as const)('%s', (id) => {
    const { flight } = sequenceOf(id).motion!
    const [takeoff, touchdown] = [flight!.takeoff, flight!.touchdown]
    const frames = readings[id].frames
    const pelvisAt = (t: number): number => at(id, t).pelvisY

    it('dips before it pushes: the pelvis goes under 70% of the standing height before the take-off and the arms swing back then up over the head', () => {
      const before = frames.filter((f) => f.t < takeoff)
      expect(Math.min(...before.map((f) => f.pelvisY / hip)), 'lowest pelvis of the counter-movement').toBeLessThan(0.7)
      expect(Math.min(...frames.map((f) => f.shoulder)), 'arms swung back, degrees of shoulder flexion').toBeLessThan(-30)
      expect(Math.max(...frames.map((f) => f.shoulder)), 'arms swung up, degrees').toBeGreaterThan(140)
      const dip = before.reduce((a, b) => (b.pelvisY < a.pelvisY ? b : a))
      expect(dip.t, 'the dip is before the push').toBeLessThan(takeoff - 0.15)
    })

    it('the soles are on the floor before the take-off and after the touch-down, and in the air between: off at the take-off, on at the landing, never under', () => {
      for (const f of frames) {
        if (f.t <= takeoff || f.t >= touchdown) expect(f.low, `contact at ${f.t.toFixed(3)} s`).toBeLessThan(CONTACT)
      }
      expect(firstFrame(id, takeoff + 0.06, () => true).low, 'sole 60 ms after the take-off, metres').toBeGreaterThan(0.05)
      expect(Math.max(...frames.map((f) => f.low)), 'highest sole, metres').toBeGreaterThan(0.35)
      const late = frames.filter((f) => f.t > touchdown - 0.05 && f.t < touchdown - 0.005)
      expect(Math.min(...late.map((f) => f.low)), 'still above the floor just before the touch-down').toBeGreaterThanOrEqual(0)
      expect(at(id, touchdown + 0.005).low, 'in contact just after').toBeLessThan(CONTACT)
    })

    it('the pelvis follows a parabola of 9.81 m/s^2 in the flight, and rises 0.4 to 0.5 m over where it left the floor (jump) or 0.3 to 0.5 (jump forward)', () => {
      const flight = Array.from({ length: 41 }, (_, i): [number, number] => {
        const t = takeoff + ((touchdown - takeoff) * (i + 0.5)) / 41
        return [t, pelvisAt(t)]
      })
      const parabola = parabolaOf(flight)
      expect(parabola.fall, 'fall of the pelvis in the flight, m/s^2').toBeGreaterThan(G * 0.99)
      expect(parabola.fall, 'fall of the pelvis in the flight, m/s^2').toBeLessThan(G * 1.01)
      expect(parabola.residual, 'worst distance of the pelvis from its parabola, metres').toBeLessThan(0.005)
      const flying = frames.filter((f) => f.t > takeoff && f.t < touchdown)
      const rise = Math.max(...flying.map((f) => f.pelvisY)) - pelvisAt(takeoff)
      expect(rise, 'pelvis rise over the take-off, metres').toBeGreaterThan(id === 'jump' ? 0.4 : 0.3)
      expect(rise, 'pelvis rise over the take-off, metres').toBeLessThan(0.5)
      // the pelvis has the same speed either side of the take-off and the touch-down (no kink): the legs hand it over
      const speed = (t: number, side: 1 | -1): number => (side === 1 ? (pelvisAt(t + 0.01) - pelvisAt(t)) / 0.01 : (pelvisAt(t) - pelvisAt(t - 0.01)) / 0.01)
      expect(Math.abs(speed(takeoff, 1) - speed(takeoff, -1)), 'pelvis speed step at the take-off, m/s').toBeLessThan(0.4)
      expect(Math.abs(speed(touchdown, 1) - speed(touchdown, -1)), 'pelvis speed step at the touch-down, m/s').toBeLessThan(0.7)
    })

    it('the landing is absorbed: the pelvis sinks under 70% of the standing height with the knee bent past 60 degrees, and the feet do not slide', () => {
      const after = frames.filter((f) => f.t >= touchdown)
      expect(Math.min(...after.map((f) => f.pelvisY / hip)), 'lowest pelvis after the landing').toBeLessThan(0.7)
      expect(Math.max(...after.map((f) => f.knee)), 'knee flexion after the landing, degrees').toBeGreaterThan(60)
      const slide = (list: readonly Frame[]): number => Math.max(...list.map((f) => f.ballZ)) - Math.min(...list.map((f) => f.ballZ))
      expect(slide(frames.filter((f) => f.t <= takeoff)), 'balls of the feet slide before the take-off, metres').toBeLessThan(0.02)
      expect(slide(after), 'balls of the feet slide after the landing, metres').toBeLessThan(0.02)
    })

    if (id === 'jump') {
      it('goes up and comes down where it stood: the root ends within 5 cm of where it began', () => {
        expect(Math.abs(compileSequence(skeleton, sequenceOf(id)).poses.at(-1)![2]!)).toBeLessThan(0.05)
      })
    } else {
      it('moves forward: 1.0 to 1.3 m in the air, 1.2 m or more by the end, the root moving at 1.8 m/s at the take-off', () => {
        expect(at(id, touchdown).pelvisZ - at(id, takeoff).pelvisZ, 'distance in the air, metres').toBeGreaterThan(1.0)
        expect(at(id, touchdown).pelvisZ - at(id, takeoff).pelvisZ, 'distance in the air, metres').toBeLessThan(1.3)
        expect(compileSequence(skeleton, sequenceOf(id)).poses.at(-1)![2]!, 'distance by the end, metres').toBeGreaterThan(1.2)
        expect((at(id, takeoff + 0.1).pelvisZ - at(id, takeoff + 0.02).pelvisZ) / 0.08, 'speed in the air, m/s').toBeGreaterThan(1.7)
      })
    }
  })

  describe('land', () => {
    const frames = readings.land.frames
    const { flight } = sequenceOf('land').motion!
    const touchdown = flight!.touchdown
    it('falls about a metre from rest at the speed gravity gives, then takes it up with the hip, knee and ankle', () => {
      expect(frames[0]!.low, 'height of the soles at the start, metres').toBeGreaterThan(0.8)
      expect(frames[0]!.low, 'height of the soles at the start, metres').toBeLessThan(1.1)
      const fall = parabolaOf(Array.from({ length: 41 }, (_, i): [number, number] => [(touchdown * (i + 0.5)) / 41, at('land', (touchdown * (i + 0.5)) / 41).pelvisY]))
      expect(fall.fall, 'fall of the pelvis, m/s^2').toBeGreaterThan(G * 0.99)
      expect(fall.fall, 'fall of the pelvis, m/s^2').toBeLessThan(G * 1.01)
      expect(fall.residual, 'worst distance of the pelvis from its parabola, metres').toBeLessThan(0.005)
      const after = frames.filter((f) => f.t >= touchdown)
      expect(Math.min(...after.map((f) => f.pelvisY / hip)), 'lowest pelvis after the touch-down').toBeLessThan(0.7)
      expect(Math.max(...after.map((f) => f.knee)), 'knee flexion after the touch-down, degrees').toBeGreaterThan(60)
      expect(at('land', touchdown - 0.02).knee, 'knees already bent a little before the contact, degrees').toBeGreaterThan(10)
      for (const f of frames.filter((x) => x.t >= touchdown)) expect(f.low, `contact at ${f.t.toFixed(3)} s`).toBeLessThan(CONTACT)
      const ball = after.map((f) => f.ballZ)
      expect(Math.max(...ball) - Math.min(...ball), 'feet slide, metres').toBeLessThan(0.02)
    })
  })
})
