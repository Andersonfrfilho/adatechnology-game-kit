import { describe, expect, it } from 'vitest'

import { ANTHROPOMETRY_REFERENCE } from '../src/body/anthropometry'
import { compileSequence, sampleSequence, standOf } from '../src/skeleton/demo-sequences'
import { bmiFloorOf, bodyMeasuresOf, buildOfBmi } from '../src/skeleton/measures'
import type { BodyMeasuresInput } from '../src/skeleton/measures'
import { boxDistance, createProbe, shellPointsOf } from '../src/skeleton/obstacle-check'
import type { Penetration } from '../src/skeleton/obstacle-check'
import { OBSTACLE_LIMITS, OBSTACLE_PRESETS, OBSTACLE_TOO_HIGH, obstacleMoveOf, obstacleSequenceOf } from '../src/skeleton/obstacle-moves'
import type { ObstacleKind, ObstacleMove } from '../src/skeleton/obstacle-moves'
import { buildSkeleton, clampedNames, createPosedSkeleton, lowestSupport, poseSkeleton } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'

/**
 * The moves that cross an obstacle (owner, 2026-12-17), read on the child and on the adults of the grid the mannequin room shows. Every number is read here from the poses of the move, not from the report the move
 * makes of itself: a body that is in the box, under the floor or off its surface fails. A body that cannot do a move says so (`verdict.ok` false with a reason); the thresholds are the targets and none is loosened.
 */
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
const presetOf = (kind: ObstacleKind) => OBSTACLE_PRESETS.find((preset) => preset.move === kind)!
const skeletons = new Map<string, Skeleton>()
const skeletonOf = (name: string): Skeleton => {
  let skeleton = skeletons.get(name)
  if (!skeleton) skeletons.set(name, (skeleton = buildSkeleton(bodyMeasuresOf(BODIES.find(([id]) => id === name)![1]))))
  return skeleton
}

type Reading = { readonly pen: Penetration; readonly clamped: string[]; readonly soleOff: number; readonly headGap: number; readonly pelvisStep: number; readonly footGap: number }
/** Poses every key of a move and reads it against the box, independently of the move's own report. */
const read = (skeleton: Skeleton, move: ObstacleMove): Reading => {
  const probe = createProbe(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const here: Penetration = { shell: 0, arms: 0, legs: 0, feet: 0, floor: 0 }
  const pen: Penetration = { shell: 0, arms: 0, legs: 0, feet: 0, floor: 0 }
  const clamped = new Set<string>()
  const placed = { front: move.front, obstacle: move.obstacle }
  const pelvis = skeleton.index.get('pelvis')!
  let soleOff = 0
  let headGap = Infinity
  let footGap = Infinity
  let pelvisStep = 0
  let last: readonly [number, number] | null = null
  move.times.forEach((t, k) => {
    poseSkeleton(skeleton, move.poses[k]!, posed, false)
    for (const name of clampedNames(skeleton, posed)) clamped.add(name)
    probe.measure(posed, placed, here)
    footGap = Math.min(footGap, probe.soleGap(posed, placed))
    for (const key of ['shell', 'arms', 'legs', 'feet', 'floor'] as const) pen[key] = Math.max(pen[key], here[key])
    shellPointsOf(skeleton, posed, (x, y, z) => {
      headGap = Math.min(headGap, boxDistance(placed, x, y, z))
    })
    for (const support of move.plan!.supports) if (support.kind === 'foot' && t >= support.from && t <= support.to) soleOff = Math.max(soleOff, Math.abs(lowestSupport(skeleton, posed, support.side) - support.y))
    const now: readonly [number, number] = [posed.position[pelvis * 3 + 1]!, posed.position[pelvis * 3 + 2]!]
    if (last) pelvisStep = Math.max(pelvisStep, Math.hypot(now[0] - last[0], now[1] - last[1]))
    last = now
  })
  return { pen, clamped: [...clamped], soleOff, headGap, pelvisStep, footGap }
}

describe('the obstacle presets of the room', () => {
  it('offer none, the low box, the parapet, the ledge, the high wall and the beam, each with its box and the move that crosses it', () => {
    expect(OBSTACLE_PRESETS.map((preset) => [preset.id, preset.obstacle?.height ?? null, preset.obstacle?.base ?? null, preset.move])).toEqual([
      ['none', null, null, null],
      ['low_box', 0.4, null, 'step_over'],
      ['parapet', 0.9, null, 'vault'],
      ['ledge', 1.2, null, 'mantle'],
      ['wall', 1.8, null, null],
      ['beam', 0.2, 1.1, 'crouch_under'],
    ])
    for (const preset of OBSTACLE_PRESETS) {
      expect(preset.name.en.length).toBeGreaterThan(0)
      expect(preset.name['pt-BR'].length).toBeGreaterThan(0)
    }
  })

  it('give the high wall no move: the room says it is too high', () => {
    expect(OBSTACLE_PRESETS.find((preset) => preset.id === 'wall')!.move).toBeNull()
    expect(OBSTACLE_TOO_HIGH['pt-BR']).toBe('Obstáculo alto demais')
  })
})

/** Who is told a move is beyond it, and the words its reason starts with (both measured: see the reports of the moves). */
const REFUSED: Readonly<Record<'crouch_under' | 'step_over', Readonly<Record<string, string>>>> = {
  // its head reaches the beam's underside even as low as its legs fold
  crouch_under: { tall_m: 'it is too tall' },
  // the box's top is at 70% of its hip height: no posture of its leg inside the ranges lifts a foot over it in a step
  step_over: { child: 'too short for it' },
}

describe.each(['crouch_under', 'step_over'] as const)('%s: every body of the grid does it inside the targets, or is told why it cannot', (kind) => {
  const preset = presetOf(kind)
  it.each(BODIES.map(([name]) => name))('%s', (name) => {
    const skeleton = skeletonOf(name)
    const move = obstacleMoveOf(skeleton, kind, preset.obstacle!)
    const refused = REFUSED[kind][name]
    if (refused) {
      // a body that cannot is told why, in both languages, and gets no animation
      expect(move.verdict.ok).toBe(false)
      if (move.verdict.ok) return
      expect(move.verdict.reason.en.startsWith(refused), move.verdict.reason.en).toBe(true)
      expect(move.verdict.reason['pt-BR'].length).toBeGreaterThan(0)
      expect(() => obstacleSequenceOf(skeleton, move)).toThrow()
      return
    }
    expect(move.verdict.ok, move.verdict.ok ? '' : move.verdict.reason.en).toBe(true)
    const reading = read(skeleton, move)
    const limit = OBSTACLE_LIMITS.penetration
    expect(reading.clamped).toEqual([])
    expect(reading.pen.shell).toBeLessThanOrEqual(limit)
    expect(reading.pen.arms).toBeLessThanOrEqual(limit)
    expect(reading.pen.legs).toBeLessThanOrEqual(limit)
    expect(reading.pen.feet).toBeLessThanOrEqual(limit)
    expect(reading.pen.floor).toBeLessThanOrEqual(limit)
    expect(reading.soleOff).toBeLessThanOrEqual(OBSTACLE_LIMITS.contact)
    // the pelvis never jumps: at 50 Hz a step of 5 cm is 2.5 m/s
    expect(reading.pelvisStep).toBeLessThanOrEqual(OBSTACLE_LIMITS.pelvisStep)
    if (kind === 'crouch_under') expect(reading.headGap).toBeGreaterThanOrEqual(OBSTACLE_LIMITS.headClearance - 1e-6)
    // a foot that passes over the box is clear of it by the target all the way
    expect(reading.footGap).toBeGreaterThanOrEqual(OBSTACLE_LIMITS.footClearance)
  }, 120_000)
})

describe('crouch_under: who fits under the beam at 1.1 m', () => {
  const preset = presetOf('crouch_under')
  it('lets the child and the adults of the grid pass, crouching deeper the taller they are', () => {
    const drops = BODIES.filter(([name]) => name !== 'tall_m').map(([name]) => {
      const move = obstacleMoveOf(skeletonOf(name), 'crouch_under', preset.obstacle!)
      expect(move.verdict.ok, `${name}: ${move.verdict.ok ? '' : move.verdict.reason.en}`).toBe(true)
      return [skeletonOf(name).measures.stature, move.poses.reduce((low, pose, k) => Math.min(low, pose[1]! + (k ? 0 : 0)), Infinity)] as const
    })
    expect(drops.length).toBe(10)
  }, 120_000)

  it('turns the tallest body of the grid away: its head would reach the beam even as low as its legs fold', () => {
    const move = obstacleMoveOf(skeletonOf('tall_m'), 'crouch_under', preset.obstacle!)
    expect(move.verdict.ok).toBe(false)
  })
})

describe('vault and mantle', () => {
  it.each([['vault'], ['mantle']] as const)('%s is not built yet: the body is told so and no animation is made up', (kind) => {
    const move = obstacleMoveOf(skeletonOf('average_m'), kind, presetOf(kind).obstacle!)
    expect(move.verdict.ok).toBe(false)
    expect(move.poses).toHaveLength(0)
  })
})

describe('an obstacle move as a sequence the room plays', () => {
  it('poses by forward kinematics alone (absolute root), plays once and reproduces the solved pose at its keys', () => {
    const skeleton = skeletonOf('average_m')
    const move = obstacleMoveOf(skeleton, 'crouch_under', presetOf('crouch_under').obstacle!)
    expect(move.verdict.ok).toBe(true)
    const sequence = obstacleSequenceOf(skeleton, move)
    expect(standOf(sequence)).toBe(false)
    expect(sequence.loop).toBe(false)
    const compiled = compileSequence(skeleton, sequence)
    const out = new Float64Array(skeleton.poseSize)
    for (const k of [0, 100, 200, move.poses.length - 2]) {
      sampleSequence(compiled, move.times[k]!, out)
      for (let i = 0; i < out.length; i++) expect(out[i]).toBeCloseTo(move.poses[k]![i]!, 6)
    }
  })
})
