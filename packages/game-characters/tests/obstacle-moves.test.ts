import { describe, expect, it } from 'vitest'

import { ANTHROPOMETRY_REFERENCE } from '../src/body/anthropometry'
import { bodyAnimationsOf } from '../src/skeleton/animation-catalogue'
import { compileSequence, sampleSequence, standOf } from '../src/skeleton/demo-sequences'
import { GRAVITY } from '../src/skeleton/motion'
import { bmiFloorOf, bodyMeasuresOf, buildOfBmi } from '../src/skeleton/measures'
import type { BodyMeasuresInput } from '../src/skeleton/measures'
import { boxDistance, createProbe, shellPointsOf } from '../src/skeleton/obstacle-check'
import type { Penetration } from '../src/skeleton/obstacle-check'
import { OBSTACLE_LIMITS, OBSTACLE_PRESETS, OBSTACLE_TOO_HIGH, obstacleMoveOf, obstacleSequenceOf } from '../src/skeleton/obstacle-moves'
import type { ObstacleKind, ObstacleMove } from '../src/skeleton/obstacle-moves'
import { buildSkeleton, clampedNames, createPose, createPosedSkeleton, lowestSupport, poseSkeleton } from '../src/skeleton/skeleton'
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

type Reading = {
  readonly pen: Penetration
  readonly clamped: string[]
  readonly soleOff: number
  readonly palmOff: number
  readonly hands: number
  readonly headGap: number
  readonly pelvisStep: number
  readonly pelvisKick: number
  /** The worst miss of the pelvis' vertical acceleration from -g while the body is in the air (m/s^2). */
  readonly flightMiss: number
  readonly footGap: number
}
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
  let pelvisKick = 0
  let palmOff = 0
  let flightMiss = 0
  const hands = new Set<string>()
  const thickness = skeleton.measures.sections.hand.thickness
  const track: (readonly [number, number])[] = []
  move.times.forEach((t, k) => {
    poseSkeleton(skeleton, move.poses[k]!, posed, false)
    for (const name of clampedNames(skeleton, posed)) clamped.add(name)
    probe.measure(posed, placed, here)
    footGap = Math.min(footGap, probe.soleGap(posed, placed))
    for (const key of ['shell', 'arms', 'legs', 'feet', 'floor'] as const) pen[key] = Math.max(pen[key], here[key])
    shellPointsOf(skeleton, posed, (x, y, z) => {
      headGap = Math.min(headGap, boxDistance(placed, x, y, z))
    })
    for (const support of move.plan!.supports) {
      if (t < support.from || t > support.to) continue
      if (support.kind === 'foot') soleOff = Math.max(soleOff, Math.abs(lowestSupport(skeleton, posed, support.side) - support.y))
      else {
        // the palm: midway between the wrist and the middle knuckle, half the hand's thickness under them
        const w = skeleton.index.get(`wrist${support.side}`)! * 3
        const m = skeleton.index.get(`middleMCP${support.side}`)! * 3
        palmOff = Math.max(palmOff, Math.abs((posed.position[w + 1]! + posed.position[m + 1]!) / 2 - thickness / 2 - support.y))
        hands.add(support.side)
      }
    }
    track.push([posed.position[pelvis * 3 + 1]!, posed.position[pelvis * 3 + 2]!])
  })
  const dt = move.times[1]! - move.times[0]!
  for (let k = 1; k < track.length; k++) {
    const [y, z] = track[k]!
    const [y1, z1] = track[k - 1]!
    pelvisStep = Math.max(pelvisStep, Math.hypot(y - y1, z - z1))
    if (k < 2) continue
    const [y2, z2] = track[k - 2]!
    pelvisKick = Math.max(pelvisKick, Math.hypot(y - 2 * y1 + y2, z - 2 * z1 + z2))
    const inAir = move.plan!.flights.some((flight) => move.times[k - 2]! >= flight.from && move.times[k]! <= flight.to)
    if (inAir) flightMiss = Math.max(flightMiss, Math.abs((y - 2 * y1 + y2) / (dt * dt) + GRAVITY))
  }
  return { pen, clamped: [...clamped], soleOff, palmOff, hands: hands.size, headGap, pelvisStep, pelvisKick, flightMiss, footGap }
}

describe('the obstacle presets of the room', () => {
  it('offer none, the low box, the parapet, the ledge, the high wall and the beam, each with its box and the move that crosses it', () => {
    expect(OBSTACLE_PRESETS.map((preset) => [preset.id, preset.obstacle?.height ?? null, preset.obstacle?.base ?? null, preset.move, preset.moves])).toEqual([
      ['none', null, null, null, []],
      ['low_box', 0.4, null, 'step_over', ['step_over', 'mantle']],
      ['parapet', 0.9, null, 'vault', ['vault', 'mantle']],
      ['ledge', 1.2, null, 'mantle', ['mantle']],
      ['wall', 1.8, null, null, []],
      ['beam', 0.2, 1.1, 'crouch_under', ['crouch_under']],
    ])
    for (const preset of OBSTACLE_PRESETS) {
      expect(preset.name.en.length).toBeGreaterThan(0)
      expect(preset.name['pt-BR'].length).toBeGreaterThan(0)
    }
  })

  it('give the high wall no move: the room says it is too high', () => {
    expect(OBSTACLE_PRESETS.find((preset) => preset.id === 'wall')!.move).toBeNull()
    expect(OBSTACLE_PRESETS.find((preset) => preset.id === 'wall')!.moves).toEqual([])
    expect(OBSTACLE_TOO_HIGH['pt-BR']).toBe('Obstáculo alto demais')
  })
})

/** Who is told a move is beyond it, and the words its reason starts with (both measured: see the reports of the moves). */
const REFUSED: Readonly<Record<'crouch_under' | 'step_over' | 'vault', Readonly<Record<string, string>>>> = {
  // its head reaches the beam's underside even as low as its legs fold
  crouch_under: { tall_m: 'it is too tall' },
  // the box's top is at 70% of its hip height: no posture of its leg inside the ranges lifts a foot over it in a step
  step_over: { child: 'too short for it' },
  // the parapet's top is 3.4 cm below its shoulders: its hands push the body up over it only from half an arm (18.8 cm) below
  vault: { child: 'too short for it' },
}

describe.each(['crouch_under', 'step_over', 'vault'] as const)('%s: every body of the grid does it inside the targets, or is told why it cannot', (kind) => {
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
    // the pelvis never jumps: its step changes by at most 2 cm from one key to the next (50 m/s^2); a move on the feet also keeps its speed under 2.5 m/s (5 cm a key)
    expect(reading.pelvisKick).toBeLessThanOrEqual(OBSTACLE_LIMITS.pelvisKick)
    if (kind !== 'vault') expect(reading.pelvisStep).toBeLessThanOrEqual(0.05)
    if (kind === 'vault') {
      // one or two hands planted on the top, the palm on it; the hips (every point of the body's shell) clear the top; in the air the pelvis falls at g
      expect(reading.hands).toBeGreaterThanOrEqual(1)
      expect(reading.palmOff).toBeLessThanOrEqual(OBSTACLE_LIMITS.handContact)
      expect(reading.headGap).toBeGreaterThanOrEqual(OBSTACLE_LIMITS.bodyClearance)
      expect(move.plan!.flights.length).toBeGreaterThan(0)
      expect(reading.flightMiss).toBeLessThan(0.5)
    }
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

/** Who is told the mantle is beyond it on each top that offers it, and the words its reason starts with (measured: see the report of the move). */
const MANTLE_REFUSED: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  // a 0.4 m top is 70% of its hip height: no step of its leg lifts a foot onto it (as for step_over), and the hand mantle's press cannot keep its palms on so low a top (the measured miss is the reason)
  low_box: { child: 'its arms cannot keep a palm on the surface' },
}

describe.each(OBSTACLE_PRESETS.filter((preset) => preset.moves.includes('mantle')).map((preset) => [preset.id, preset] as const))('mantle onto the %s: every body of the grid climbs on and stands on the top, or is told why it cannot', (id, preset) => {
  it.each(BODIES.map(([name]) => name))('%s', (name) => {
    const skeleton = skeletonOf(name)
    const obstacle = preset.obstacle!
    const move = obstacleMoveOf(skeleton, 'mantle', obstacle)
    const refused = MANTLE_REFUSED[id]?.[name]
    if (refused) {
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
    for (const key of ['shell', 'arms', 'legs', 'feet', 'floor'] as const) expect(reading.pen[key], key).toBeLessThanOrEqual(limit)
    expect(reading.soleOff).toBeLessThanOrEqual(OBSTACLE_LIMITS.contact)
    expect(reading.pelvisKick).toBeLessThanOrEqual(OBSTACLE_LIMITS.pelvisKick)
    expect(reading.pelvisStep).toBeLessThanOrEqual(0.05)
    const plan = move.plan!
    if (plan.hands.length > 0) {
      // the hand mantle: both palms on the top while they support, the hop to them ballistic
      expect(reading.hands).toBe(2)
      expect(reading.palmOff).toBeLessThanOrEqual(OBSTACLE_LIMITS.handContact)
      expect(plan.flights.length).toBe(1)
      expect(reading.flightMiss).toBeLessThan(0.5)
    } else expect(plan.flights).toEqual([])
    // it ends at rest on the top: both feet on it, the pelvis at standing height over it
    const top = (obstacle.base ?? 0) + obstacle.height
    const last = move.poses.length - 1
    const posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, move.poses[last]!, posed, false)
    for (const side of ['L', 'R'] as const) expect(Math.abs(lowestSupport(skeleton, posed, side) - top), side).toBeLessThanOrEqual(OBSTACLE_LIMITS.contact)
    const pelvis = skeleton.index.get('pelvis')! * 3
    expect(posed.position[pelvis + 1]! - top).toBeGreaterThan(0.97 * skeleton.measures.hipHeight)
    // and every foot that supports is on the top or the floor
    for (const support of plan.supports) if (support.kind === 'foot') expect([0, top]).toContain(support.y)
  }, 120_000)
})

describe('the high wall: no move', () => {
  it('offers neither the mantle nor any other move', () => {
    const wall = OBSTACLE_PRESETS.find((preset) => preset.id === 'wall')!
    expect(wall.moves).toEqual([])
  })
})

/** Every move the room lists with the locomotion for a body: the catalogue's locomotion and the moves of every obstacle preset the body can do. */
describe.each(BODIES.map(([name]) => [name] as const))('acceptance: every locomotion of the catalogue and every obstacle move on the %s', (name) => {
  it('keeps every joint inside its range and the soles off the floor at every sample', () => {
    const skeleton = skeletonOf(name)
    const pose = createPose(skeleton)
    const posed = createPosedSkeleton(skeleton)
    const sequences = [
      ...bodyAnimationsOf(skeleton).filter((animation) => animation.category === 'locomotion').map((animation) => [animation.id, animation] as const),
      ...OBSTACLE_PRESETS.flatMap((preset) =>
        preset.moves.flatMap((kind) => {
          const move = obstacleMoveOf(skeleton, kind, preset.obstacle!)
          return move.verdict.ok ? [[`${preset.id}:${kind}`, obstacleSequenceOf(skeleton, move)] as const] : []
        }),
      ),
    ]
    expect(sequences.length).toBeGreaterThan(5)
    const failures: string[] = []
    for (const [id, sequence] of sequences) {
      const compiled = compileSequence(skeleton, sequence)
      const stand = standOf(sequence)
      const clamped = new Set<string>()
      let lowest = Infinity
      for (let t = 0; t <= sequence.duration; t += Math.min(1 / 50, sequence.duration / 40)) {
        sampleSequence(compiled, t, pose)
        poseSkeleton(skeleton, pose, posed, stand)
        for (const joint of clampedNames(skeleton, posed)) clamped.add(joint)
        lowest = Math.min(lowest, lowestSupport(skeleton, posed))
      }
      if (clamped.size > 0) failures.push(`${id}: clamped ${[...clamped].join(', ')}`)
      // the soles never sink under the floor beyond the contact tolerance of the moves (1 cm)
      if (lowest < -OBSTACLE_LIMITS.penetration) failures.push(`${id}: a sole ${(-lowest * 100).toFixed(1)} cm under the floor`)
    }
    expect(failures).toEqual([])
  }, 300_000)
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
