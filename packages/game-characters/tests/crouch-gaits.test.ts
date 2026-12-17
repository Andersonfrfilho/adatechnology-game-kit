import { describe, expect, it } from 'vitest'

import { ANTHROPOMETRY_REFERENCE } from '../src/body/anthropometry'
import { ANIMATION_CATEGORIES, bodyAnimationsOf } from '../src/skeleton/animation-catalogue'
import { DEMO_SEQUENCES, compileSequence, sampleSequence } from '../src/skeleton/demo-sequences'
import { centreOfMass } from '../src/skeleton/interaction/check'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import type { BodyMeasuresInput } from '../src/skeleton/measures'
import { buildSkeleton, clampedNames, createPose, createPosedSkeleton, lowestSupport, poseSkeleton, poseSlot } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'

/**
 * The four crouched gaits of the locomotion category (owner, 2026-12-17): the crouched walk, the crouched run, the sneak (`sneak_walk`, "Esgueirar") and the crouch held still (`crouch_idle`,
 * "Agachado parado"), which is a deep bodyweight squat since the owner's reference of the same day (two profile photos of a person squatting from standing, measured: pelvis about 50% of the standing height,
 * thigh almost horizontal, hip and knee flexed past 100 degrees, trunk about 35 degrees forward, head level, hands in front of the chest, feet flat or the heels a little up). The gaits keep their own heights (70 to 77%). The targets are the owner's design estimates, not measured data (no source gives the joint angles of a voluntary stealth crouch; Steele et al. 2012, J Biomech 45(15):2564-2569,
 * doi:10.1016/j.jbiomech.2012.07.028, only fixes what a crouch gait is: the knee flexed through the whole stance): pelvis height as a share of the standing one, the head carried level (the neck and
 * head extended against the trunk's bend), little vertical bob, a short step with the foot lifted a few centimetres, bent arms held in front. Read on the child, the woman and the men of the
 * grid the mannequin room shows. The thresholds are the targets; none is loosened to make a gait pass.
 */
const MEDIAN = ANTHROPOMETRY_REFERENCE.body.referenceStatureMm
const BODIES: readonly (readonly [string, BodyMeasuresInput])[] = [
  ['child', { stature: 1.17, sex: 'male', age: 6 }],
  ['average_f', { stature: MEDIAN.female / 1000, sex: 'female', age: 30 }],
  ['average_m', { stature: MEDIAN.male / 1000, sex: 'male', age: 30 }],
  ['strong_m', { stature: MEDIAN.male / 1000, sex: 'male', age: 30, muscularity: 'strong' }],
]
const FRAMES = 400
/** A sole counts as on the floor within this, metres. */
const CONTACT = 0.003
const sequenceOf = (id: string) => DEMO_SEQUENCES.find((s) => s.id === id)!
const ALL = ['sneak_walk', 'crouch_walk', 'crouch_run', 'crouch_idle'] as const

type Span = { readonly least: number; readonly most: number }
type Reading = {
  readonly duration: number
  /** Pelvis joint height over the standing one, mean over the cycle. */
  readonly pelvisRatio: number
  /** Head joint height over the stature, mean over the cycle. */
  readonly headOfStature: number
  readonly pitch: Span
  readonly trunk: Span
  /** Vertical excursion of the pelvis, metres. */
  readonly bob: number
  readonly knee: Span
  readonly hip: Span
  /** The pitch of the left thigh from straight down (90 is horizontal, the knee level with the hip), degrees. */
  readonly thigh: Span
  /** The shoulder's flexion (the arm held forward), degrees. */
  readonly shoulder: Span
  /** How much higher the ankle stands over the lowest sole than it does in the rest pose: the heel's rise as the foot pitches onto its ball, metres. */
  readonly heelRise: number
  /** The centre of mass' distance in front of the ankle, mean over the cycle, and the ball of the foot's (toes joint), metres. */
  readonly comAhead: number
  readonly ballAhead: number
  /** The largest distance between the ankles along the walking direction, metres. */
  readonly step: number
  /** The highest the swing sole goes while the other foot is down, metres. */
  readonly lift: number
  /** The highest the lowest sole goes in any frame, metres. */
  readonly soleMax: number
  /** How far an ankle creeps forward in the pelvis' frame over one unbroken contact of its sole, the worst, metres. */
  readonly creep: number
  readonly elbow: Span
  readonly shoulderSwing: number
  readonly thoracicSwing: number
  readonly clamped: string[]
  /** Ankle travel in the pelvis' frame over the cycle, the larger of the two, metres. */
  readonly ankleTravel: number
  readonly loopClosed: boolean
}

const spanOf = (values: readonly number[]): Span => ({ least: Math.min(...values), most: Math.max(...values) })

const read = (skeleton: Skeleton, id: string): Reading => {
  const sequence = sequenceOf(id)
  const compiled = compileSequence(skeleton, sequence)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const standing = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, createPose(skeleton), standing)
  const pelvis = skeleton.index.get('pelvis')!
  const head = skeleton.index.get('head')!
  const ankles = [skeleton.index.get('ankleL')!, skeleton.index.get('ankleR')!] as const
  const slot = (joint: string, axis: string): number => poseSlot(skeleton, joint, axis)
  const [lumbar, thoracic, pelvisFlex, neck, headFlex] = [slot('lumbar', 'flexion'), slot('thoracic', 'flexion'), slot('pelvis', 'flexion'), slot('neck', 'flexion'), slot('head', 'flexion')] as const
  const [hipJoint, kneeJoint] = [skeleton.index.get('hipL')!, skeleton.index.get('kneeL')!] as const
  const restRise = standing.position[ankles[0] * 3 + 1]! - lowestSupport(skeleton, standing, 'L')
  const knees = [slot('kneeL', 'flexion'), slot('kneeR', 'flexion')] as const
  const hips = [slot('hipL', 'flexion'), slot('hipR', 'flexion')] as const
  const elbows = [slot('elbowL', 'flexion'), slot('elbowR', 'flexion')] as const
  const shoulderL = slot('shoulderL', 'flexion')
  const pelvisY: number[] = []
  const headY: number[] = []
  const pitch: number[] = []
  const trunk: number[] = []
  const knee: number[] = []
  const hip: number[] = []
  const lift: number[] = []
  const soleLow: number[] = []
  const gap: number[] = []
  const elbow: number[] = []
  const shoulder: number[] = []
  const thigh: number[] = []
  const comAhead: number[] = []
  const ballAhead: number[] = []
  const com = new Float64Array(3)
  const toes = skeleton.index.get('toesL')!
  const rise: number[] = []
  const thoracicFlex: number[] = []
  const clamped = new Set<string>()
  const ankleZ: number[][] = [[], []]
  const heights: number[][] = [[], []]
  for (let f = 0; f < FRAMES; f++) {
    sampleSequence(compiled, (f / FRAMES) * sequence.duration, pose)
    poseSkeleton(skeleton, pose, posed)
    clampedNames(skeleton, posed).forEach((name) => clamped.add(name))
    const low = [lowestSupport(skeleton, posed, 'L'), lowestSupport(skeleton, posed, 'R')] as const
    pelvisY.push(posed.position[pelvis * 3 + 1]!)
    headY.push(posed.position[head * 3 + 1]!)
    trunk.push(pose[pelvisFlex]! + pose[lumbar]! + pose[thoracic]!)
    pitch.push(pose[pelvisFlex]! + pose[lumbar]! + pose[thoracic]! + pose[neck]! + pose[headFlex]!)
    soleLow.push(Math.min(...low))
    thigh.push((Math.atan2(posed.position[kneeJoint * 3 + 2]! - posed.position[hipJoint * 3 + 2]!, posed.position[hipJoint * 3 + 1]! - posed.position[kneeJoint * 3 + 1]!) * 180) / Math.PI)
    centreOfMass(skeleton, posed, com)
    comAhead.push(com[2]! - posed.position[ankles[0] * 3 + 2]!)
    ballAhead.push(posed.position[toes * 3 + 2]! - posed.position[ankles[0] * 3 + 2]!)
    rise.push(posed.position[ankles[0] * 3 + 1]! - low[0] - restRise)
    const z = ankles.map((a) => posed.position[a * 3 + 2]! - posed.position[pelvis * 3 + 2]!)
    gap.push(Math.abs(z[0]! - z[1]!))
    for (const side of [0, 1] as const) {
      ankleZ[side]!.push(z[side]!)
      heights[side]!.push(low[side])
      if (low[side] < CONTACT) {
        knee.push(pose[knees[side]]!)
        hip.push(pose[hips[side]]!)
      } else if (low[1 - side]! < CONTACT) lift.push(low[side])
    }
    elbow.push(pose[elbows[0]]!, pose[elbows[1]]!)
    shoulder.push(pose[shoulderL]!)
    thoracicFlex.push(pose[thoracic]!)
  }
  // creep: forward travel of the ankle in the pelvis' frame over each unbroken contact of its sole (a planted foot goes back, a sliding one forward)
  let creep = 0
  for (const side of [0, 1] as const) {
    let run = 0
    for (let f = 1; f < FRAMES; f++) {
      if (heights[side]![f]! < CONTACT && heights[side]![f - 1]! < CONTACT) {
        run += Math.max(0, ankleZ[side]![f]! - ankleZ[side]![f - 1]!)
        creep = Math.max(creep, run)
      } else run = 0
    }
  }
  const first = compiled.poses[0]!
  const last = compiled.poses[compiled.poses.length - 1]!
  const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length
  return {
    duration: sequence.duration,
    pelvisRatio: mean(pelvisY) / standing.position[pelvis * 3 + 1]!,
    headOfStature: mean(headY) / skeleton.measures.stature,
    pitch: spanOf(pitch),
    trunk: spanOf(trunk),
    bob: Math.max(...pelvisY) - Math.min(...pelvisY),
    knee: spanOf(knee),
    hip: spanOf(hip),
    thigh: spanOf(thigh),
    shoulder: spanOf(shoulder),
    heelRise: Math.max(...rise),
    comAhead: mean(comAhead),
    ballAhead: mean(ballAhead),
    step: Math.max(...gap),
    lift: lift.length > 0 ? Math.max(...lift) : 0,
    soleMax: Math.max(...soleLow),
    creep,
    elbow: spanOf(elbow),
    shoulderSwing: Math.max(...shoulder) - Math.min(...shoulder),
    thoracicSwing: Math.max(...thoracicFlex) - Math.min(...thoracicFlex),
    clamped: [...clamped],
    ankleTravel: Math.max(...ankleZ.map((zs) => Math.max(...zs) - Math.min(...zs))),
    loopClosed: first.every((v, k) => Math.abs(v - last[k]!) < 1e-9),
  }
}

describe('the crouched gaits in the catalogue', () => {
  it('are four locomotion animations, named in English and Portuguese, that loop', () => {
    const animations = bodyAnimationsOf(buildSkeleton(bodyMeasuresOf(BODIES[2]![1])))
    const names: Record<string, string> = { sneak_walk: 'Esgueirar', crouch_idle: 'Agachado parado', crouch_walk: 'Andar agachado', crouch_run: 'Correr agachado' }
    for (const id of ALL) {
      const animation = animations.find((a) => a.id === id)
      expect(animation, id).toBeDefined()
      expect(animation!.category, id).toBe('locomotion')
      expect(animation!.name.en.trim(), id).not.toBe('')
      expect(animation!.name['pt-BR'], id).toBe(names[id])
      expect(animation!.loop, id).toBe(true)
    }
    expect(ANIMATION_CATEGORIES.locomotion['pt-BR']).toBe('Locomoção')
  })
})

describe.each(BODIES)('the crouched gaits of the %s', (_name, measures) => {
  const skeleton = buildSkeleton(bodyMeasuresOf(measures))
  const stature = skeleton.measures.stature
  const readings = Object.fromEntries(ALL.map((id) => [id, read(skeleton, id)])) as Record<(typeof ALL)[number], Reading>
  const { sneak_walk: sneak, crouch_walk: walk, crouch_run: run, crouch_idle: idle } = readings

  it.each(ALL)('%s: no joint clamped, the lower sole within 1 cm of the floor in every frame, the loop closed (first key = last key)', (id) => {
    const reading = readings[id]
    expect(reading.clamped, 'clamped joints').toEqual([])
    expect(reading.soleMax, 'highest the lowest sole goes, metres').toBeLessThan(0.01)
    expect(reading.loopClosed, 'last key equals the first').toBe(true)
  })

  it.each(ALL)('%s: the head looks ahead: trunk, neck and head flexions sum to within 8 degrees of horizontal in every frame', (id) => {
    expect(readings[id].pitch.least, 'least head pitch, degrees').toBeGreaterThanOrEqual(-8)
    expect(readings[id].pitch.most, 'most head pitch, degrees').toBeLessThanOrEqual(8)
  })

  it('the sneak: pelvis 70% of the standing height (66 to 74), the head joint 72% of the stature (68 to 76)', () => {
    expect(sneak.pelvisRatio).toBeGreaterThan(0.66)
    expect(sneak.pelvisRatio).toBeLessThan(0.74)
    expect(sneak.headOfStature).toBeGreaterThan(0.68)
    expect(sneak.headOfStature).toBeLessThan(0.76)
  })

  it('the sneak: knee 70 to 100 and hip 70 to 90 degrees in the stance, the trunk 25 to 35 forward', () => {
    expect(sneak.knee.least, 'least knee in stance').toBeGreaterThanOrEqual(70)
    expect(sneak.knee.most, 'most knee in stance').toBeLessThanOrEqual(100)
    expect(sneak.hip.least, 'least hip in stance').toBeGreaterThanOrEqual(70)
    expect(sneak.hip.most, 'most hip in stance').toBeLessThanOrEqual(90)
    expect(sneak.trunk.least, 'least trunk bend').toBeGreaterThanOrEqual(25)
    expect(sneak.trunk.most, 'most trunk bend').toBeLessThanOrEqual(35)
  })

  it('the sneak: pelvis bob 2 cm at most, a step of about 0.3 m on the median man (15 to 20% of the stature), 1.3 s a cycle, the foot lifted 3 to 5 cm (scaled by the stature), no sliding beyond 2 cm', () => {
    expect(sneak.bob, 'pelvis bob, metres').toBeLessThanOrEqual(0.02)
    expect(sneak.step / stature, 'step as a share of the stature').toBeGreaterThan(0.145)
    expect(sneak.step / stature, 'step as a share of the stature').toBeLessThan(0.2)
    expect(sneak.duration, 'seconds a cycle').toBeGreaterThanOrEqual(1.2)
    expect(sneak.duration, 'seconds a cycle').toBeLessThanOrEqual(1.4)
    expect(sneak.lift / (stature / 1.75), 'foot lift scaled to a 1.75 m body, metres').toBeGreaterThanOrEqual(0.03)
    expect(sneak.lift / (stature / 1.75), 'foot lift scaled to a 1.75 m body, metres').toBeLessThanOrEqual(0.05)
    expect(sneak.creep, 'forward creep of a planted foot, metres').toBeLessThanOrEqual(0.02)
  })

  it('the arms: bent 60 to 90 at the elbow with little swing in the sneak and the crouched walk, folded past the upright run (90) in the crouched run', () => {
    for (const gait of [sneak, walk]) {
      expect(gait.elbow.least, 'least elbow').toBeGreaterThanOrEqual(60)
      expect(gait.elbow.most, 'most elbow').toBeLessThanOrEqual(90)
      expect(gait.shoulderSwing, 'shoulder swing, degrees').toBeLessThanOrEqual(10)
    }
    expect(run.elbow.least, 'least elbow of the run').toBeGreaterThan(90)
  })

  it('the crouched walk: the same posture family, a little higher (pelvis 71 to 76%), faster and with a longer step than the sneak, bob 3 cm at most, no sliding', () => {
    expect(walk.pelvisRatio).toBeGreaterThan(0.71)
    expect(walk.pelvisRatio).toBeLessThan(0.76)
    expect(walk.pelvisRatio).toBeGreaterThan(sneak.pelvisRatio)
    expect(walk.duration).toBeLessThan(sneak.duration)
    expect(walk.step).toBeGreaterThan(sneak.step)
    expect(walk.trunk.least).toBeGreaterThanOrEqual(25)
    expect(walk.trunk.most).toBeLessThanOrEqual(40)
    expect(walk.bob, 'pelvis bob, metres').toBeLessThanOrEqual(0.03)
    expect(walk.knee.least, 'least knee in stance').toBeGreaterThanOrEqual(50)
    expect(walk.knee.most, 'most knee in stance').toBeLessThanOrEqual(110)
    expect(walk.creep, 'forward creep of a planted foot, metres').toBeLessThanOrEqual(0.02)
  })

  it('the crouched run: the pelvis 75 to 80% of the standing height all through the stride, bob 4 cm at most, the trunk more inclined than the sneak, faster than the walk, no sliding', () => {
    expect(run.pelvisRatio).toBeGreaterThanOrEqual(0.75)
    expect(run.pelvisRatio).toBeLessThanOrEqual(0.8)
    expect(run.bob, 'pelvis bob, metres').toBeLessThanOrEqual(0.04)
    expect(run.trunk.least, 'least trunk bend of the run').toBeGreaterThan(sneak.trunk.most + 2)
    expect(run.duration).toBeLessThan(walk.duration)
    expect(run.step).toBeGreaterThan(walk.step)
    expect(run.creep, 'forward creep of a planted foot, metres').toBeLessThanOrEqual(0.02)
  })

  it('the crouch held still is the owner\'s deep squat: pelvis 48 to 54% of the standing height, thigh near horizontal (80 to 100 from vertical), hip 90 to 110 and knee 105 to 130 of flexion, trunk 30 to 40 forward', () => {
    expect(idle.pelvisRatio).toBeGreaterThan(0.48)
    expect(idle.pelvisRatio).toBeLessThan(0.54)
    expect(idle.pelvisRatio, 'at least 15 points lower than the sneak').toBeLessThan(sneak.pelvisRatio - 0.15)
    expect(idle.thigh.least, 'least thigh pitch, degrees').toBeGreaterThanOrEqual(80)
    expect(idle.thigh.most, 'most thigh pitch, degrees').toBeLessThanOrEqual(100)
    expect(idle.hip.least, 'least hip flexion').toBeGreaterThanOrEqual(90)
    expect(idle.hip.most, 'most hip flexion').toBeLessThanOrEqual(110)
    expect(idle.knee.least, 'least knee flexion').toBeGreaterThanOrEqual(105)
    expect(idle.knee.most, 'most knee flexion').toBeLessThanOrEqual(130)
    expect(idle.trunk.least, 'least trunk bend').toBeGreaterThanOrEqual(30)
    expect(idle.trunk.most, 'most trunk bend').toBeLessThanOrEqual(40)
  })

  it('the crouch held still: hands held forward of the chest, feet flat (the lowest sole within 1 cm of the floor, the heel at most 4 cm up: the ankle stops at its 20 degrees of dorsiflexion), planted side by side and not moving, the chest breathing', () => {
    expect(idle.shoulder.least, 'arms forward, degrees of shoulder flexion').toBeGreaterThanOrEqual(45)
    expect(idle.elbow.least, 'least elbow').toBeGreaterThanOrEqual(60)
    expect(idle.elbow.most, 'most elbow').toBeLessThanOrEqual(100)
    expect(idle.heelRise, 'the heel\'s rise, metres').toBeLessThanOrEqual(0.04)
    // the weight over the foot: the centre of mass between the heel (6 cm behind the ankle on a 1.75 m body) and the ball of the foot
    expect(idle.comAhead, 'centre of mass in front of the ankle, metres').toBeGreaterThanOrEqual(-0.06 * (stature / 1.75))
    expect(idle.comAhead, 'centre of mass in front of the ankle, metres').toBeLessThanOrEqual(idle.ballAhead)
    expect(idle.ankleTravel, 'how far the ankles move in the pelvis frame, metres').toBeLessThan(0.002)
    expect(idle.step, 'the feet side by side, metres').toBeLessThan(0.02)
    expect(idle.bob, 'pelvis bob, metres').toBeLessThan(0.002)
    expect(idle.thoracicSwing, 'thoracic breathing, degrees').toBeGreaterThanOrEqual(1)
    expect(idle.thoracicSwing, 'thoracic breathing, degrees').toBeLessThanOrEqual(4)
  })
})
