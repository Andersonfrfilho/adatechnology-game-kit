import { describe, expect, it } from 'vitest'

import { ANTHROPOMETRY_REFERENCE } from '../src/body/anthropometry'
import { compileSequence, samplePose } from '../src/skeleton/demo-sequences'
import { bmiFloorOf, bodyMeasuresOf, buildOfBmi } from '../src/skeleton/measures'
import type { BodyMeasuresInput } from '../src/skeleton/measures'
import {
  CYCLE_GAITS,
  GROUND_CLIPS,
  GROUND_CYCLES,
  GROUND_PARTS,
  checkGroundAnimation,
  groundAnimationsOf,
  groundFailureLine,
  groundOf,
  limbCentreOf,
  lowestOf,
  partHeights,
  partIndex,
  placeGroundFrame,
  lateContact,
  planted,
} from '../src/skeleton/ground/index'
import { buildSkeleton, clampedNames, createPose, createPosedSkeleton, poseSkeleton } from '../src/skeleton/skeleton'

/**
 * Lying down, lying face down, crawling on the hands and knees, crawling on the belly and getting up (owner, 2026-12-17). Read on the child and on the adults of the grid (thin, average, full and strong of each sex,
 * the short and the tall). The way up (`get_up`) lasts as long as the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu; free for all uses) shows: "Get Up From Ground" 139_16 5.5 s, "...Laying on Back" 139_18 7.1 s,
 * "Get Up Face Down" 140_01 6.9 s, "...Laying on Side" 140_03 8.5 s (single subjects, so a range of 5.5 to 8.5 s). The owner asked for a quicker rise in the game (2026-12-19: "o levantar em 3 a 5 s"): the clip rises from face down in 4.0 s, near the
 * lie-to-stand median of Schwickert 2016 (3.7 s), so it is held to 3 to 5 s. The other durations (the way down, the crawl cycles, the breath) are declared estimates (Schwickert 2016 time the lie-to-stand rise at 3.7 s median), not measured data.
 *
 * The two crawl cycles are held to the targets, not to what was measured: every part a limb stands on (palm, knee, forearm and elbow, the inner foot of a leopard crawler's pushing leg) within 1 cm of the
 * floor through its support phase, a planted limb creeping forward over the floor by no more than 2 cm a support phase, no joint clamped, nothing more than 1 cm under the floor. The shapes that make each
 * crawl read as itself are asserted too, because they are what the eye judges and the contacts alone passed a leopard crawl with the hips up and a shin standing straight up:
 * - the creep: the back level (pelvis to the base of the neck within 15 degrees of horizontal), the face looking ahead along the floor (15 to 45 degrees below the horizon: the floor 0.6 to 2 m ahead of
 *   eyes half a metre up), not hanging;
 * - the leopard crawl: the chest no more than 12 cm off the floor and the pelvis joint (the hips) no more than 8 cm above where it is lying flat face down (12 cm on an adult: the hips 20 cm up at
 *   most), the shins along the floor (rising no more than 20 degrees from the knee to the ankle, far from the 30 degrees off vertical the first leopard crawl stood them at), the head lifted (the face no more than 50 degrees below the horizon).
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
const NEW = ['lie_down', 'prone_idle', 'crawl_hands_knees', 'crawl_prone', 'get_up'] as const
const FLOOR = 0.01
/** The targets of the crawl cycles (metres, degrees): a support within `CONTACT` of the floor, a planted limb creeping forward by no more than `CREEP` a support phase, no joint clamped. */
const CONTACT = 0.01
const CREEP = 0.02
const BACK_LEVEL = 15
const CREEP_FACE: readonly [number, number] = [-45, -15]
const LEOPARD = { chest: 0.12, hipsOverLying: 0.08, shinRise: 20, face: -50 } as const
const DEG = 180 / Math.PI

describe('the catalogue', () => {
  it('lists the five new moves in the ground category, named in English and Portuguese', () => {
    const names: Record<(typeof NEW)[number], string> = {
      lie_down: 'Deitar',
      prone_idle: 'Deitado de bruços',
      crawl_hands_knees: 'Engatinhar',
      crawl_prone: 'Rastejar',
      get_up: 'Levantar do chão',
    }
    const animations = groundAnimationsOf(buildSkeleton(bodyMeasuresOf(BODIES[3]![1])))
    for (const id of NEW) {
      const animation = animations.find((a) => a.id === id)
      expect(animation, id).toBeDefined()
      expect(animation!.category, id).toBe('ground')
      expect(animation!.name['pt-BR'], id).toBe(names[id])
      expect(animation!.name.en.trim(), id).not.toBe('')
    }
    expect([...GROUND_CLIPS.map((c) => c.id), ...GROUND_CYCLES.map((c) => c.id)]).toEqual(expect.arrayContaining([...NEW]))
  })
})

describe.each(BODIES)('the ground moves of the %s', (name, measures) => {
  const skeleton = buildSkeleton(bodyMeasuresOf(measures))
  const ground = groundOf(skeleton)
  const animations = groundAnimationsOf(skeleton)
  const animationOf = (id: string) => animations.find((a) => a.id === id)!
  const anglesOf = (id: string, last = false) => {
    const keys = animationOf(id).keys
    return keys[last ? keys.length - 1 : 0]!.angles
  }

  it('pass the ground checker (floor, range, contacts, balance, slide): no failure in any frame', () => {
    for (const id of NEW) {
      const failures = checkGroundAnimation(skeleton, animationOf(id))
      expect(failures.map((f) => groundFailureLine(name, f)), id).toEqual([])
    }
  }, 240_000)

  it('last as asked: 1.8 to 2.2 s down, 4.0 s up (the owner asked 3 to 5 s, near the 3.7 s of Schwickert), a 4 s breath, 1.4 s and 1.6 s a crawl cycle; the cycles loop and the others play once', () => {
    expect(animationOf('lie_down').duration).toBeGreaterThanOrEqual(1.8)
    expect(animationOf('lie_down').duration).toBeLessThanOrEqual(2.2)
    expect(animationOf('get_up').duration).toBeCloseTo(4, 6)
    expect(animationOf('get_up').duration, 'inside the 3 to 5 s the owner asked, seconds').toBeGreaterThanOrEqual(3)
    expect(animationOf('get_up').duration).toBeLessThanOrEqual(5)
    expect(animationOf('prone_idle').duration).toBeCloseTo(4, 6)
    expect(animationOf('crawl_hands_knees').duration).toBeCloseTo(1.4, 6)
    expect(animationOf('crawl_prone').duration).toBeCloseTo(1.6, 6)
    for (const id of NEW) expect(animationOf(id).loop, id).toBe(id === 'prone_idle' || id.startsWith('crawl'))
  }, 120_000)

  it('chain exactly: lie_down ends where prone_idle starts and where get_up starts (every angle), and get_up ends at the standing rest pose; lie_down starts at it', () => {
    const same = (a: Readonly<Record<string, number>>, b: Readonly<Record<string, number>>) => {
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) expect(a[key] ?? 0, key).toBeCloseTo(b[key] ?? 0, 6)
    }
    same(anglesOf('lie_down', true), anglesOf('prone_idle'))
    same(anglesOf('get_up'), anglesOf('prone_idle'))
    same(anglesOf('lie_down'), {})
    same(anglesOf('get_up', true), {})
  }, 120_000)

  it('close the loops: the last key of each cycle is its first', () => {
    for (const id of ['prone_idle', 'crawl_hands_knees', 'crawl_prone']) {
      const keys = animationOf(id).keys
      const first = keys[0]!
      const last = keys[keys.length - 1]!
      for (const key of Object.keys(first.angles)) expect(last.angles[key], `${id} ${key}`).toBeCloseTo(first.angles[key]!, 9)
    }
  }, 120_000)

  it.each(['crawl_hands_knees', 'crawl_prone'] as const)('%s: the supports within 1 cm of the floor, no creep over 2 cm a support phase, no joint clamped, no shell part under the floor by more than 1 cm', (id) => {
    const animation = animationOf(id)
    const gait = CYCLE_GAITS.find((g) => g.id === id)!
    const compiled = compileSequence(skeleton, animation)
    const pose = createPose(skeleton)
    const posed = createPosedSkeleton(skeleton)
    const heights = new Float64Array(GROUND_PARTS.length)
    const centre = new Float64Array(3)
    const pelvis = skeleton.index.get('pelvis')!
    const frames = 280
    const run: Record<string, number> = {}
    const last: Record<string, number | null> = {}
    const worst = { planted: 0, where: '', creep: 0, creeping: '', clamped: 0, clamps: '', lowest: 1, fewest: 9 }
    for (let f = 0; f < frames; f++) {
      const t = (f / frames) * animation.duration
      const phase = f / frames
      samplePose(compiled, t, pose)
      const clamped = poseSkeleton(skeleton, pose, posed, false)
      if (clamped > worst.clamped) Object.assign(worst, { clamped, clamps: `${clampedNames(skeleton, posed).join(',')} t=${t.toFixed(3)}` })
      placeGroundFrame(ground.volume, animation, t, posed)
      partHeights(ground.volume, posed, heights)
      worst.lowest = Math.min(worst.lowest, lowestOf(ground.volume, posed))
      let supports = 0
      for (const limb of gait.limbs) {
        const z = (limbCentreOf(ground.volume, posed, limb.parts, centre), centre[2]! - posed.position[pelvis * 3 + 2]!)
        if (planted(gait, limb, phase)) {
          supports++
          const groups = [...limb.planted, ...(lateContact(gait, limb, phase) ? [limb.late!.parts] : [])]
          for (const group of groups) {
            const h = Math.min(...group.map((part) => heights[partIndex(part)]!))
            if (h > worst.planted) Object.assign(worst, { planted: h, where: `${group.join('/')} t=${t.toFixed(3)}` })
          }
          if (last[limb.id] != null) {
            run[limb.id] = (run[limb.id] ?? 0) + Math.max(0, z - last[limb.id]!)
            if (run[limb.id]! > worst.creep) Object.assign(worst, { creep: run[limb.id]!, creeping: `${limb.id} t=${t.toFixed(3)}` })
          }
          last[limb.id] = z
        } else {
          run[limb.id] = 0
          last[limb.id] = null
        }
      }
      worst.fewest = Math.min(worst.fewest, supports)
    }
    expect(worst.lowest, `${name} ${id} lowest point`).toBeGreaterThanOrEqual(-FLOOR)
    expect(worst.planted, `${name} ${id} planted height (${worst.where})`).toBeLessThanOrEqual(CONTACT)
    expect(worst.creep, `${name} ${id} creep (${worst.creeping})`).toBeLessThanOrEqual(CREEP)
    expect(worst.clamped, `${name} ${id} clamped joints (${worst.clamps})`).toBe(0)
    expect(worst.fewest, `${name} ${id} limbs on the floor`).toBeGreaterThanOrEqual(2)
  }, 120_000)

  it.each(['crawl_hands_knees', 'crawl_prone'] as const)("%s: the shape of the crawl (back, head; the leopard crawl's chest, pelvis and shins)", (id) => {
    const animation = animationOf(id)
    const compiled = compileSequence(skeleton, animation)
    const pose = createPose(skeleton)
    const posed = createPosedSkeleton(skeleton)
    const heights = new Float64Array(GROUND_PARTS.length)
    const J = (joint: string): number => skeleton.index.get(joint)!
    const at = (joint: string): [number, number, number] => [posed.position[J(joint) * 3]!, posed.position[J(joint) * 3 + 1]!, posed.position[J(joint) * 3 + 2]!]
    /** Degrees a segment rises over the horizontal (negative: falls). */
    const rise = (from: string, to: string): number => {
      const a = at(from)
      const b = at(to)
      return Math.asin((b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])) * DEG
    }
    /** Degrees the face looks over the horizon: the head's forward axis (z in the head's frame) in the world. */
    const face = (): number => {
      const q = posed.orientation.subarray(J('head') * 4, J('head') * 4 + 4)
      return Math.asin(Math.max(-1, Math.min(1, 2 * (q[1]! * q[2]! - q[3]! * q[0]!)))) * DEG
    }
    const seen = { back: [90, -90], face: [90, -90], chest: 0, pelvis: 0, shin: 0 }
    const widen = (range: number[], v: number): void => {
      range[0] = Math.min(range[0]!, v)
      range[1] = Math.max(range[1]!, v)
    }
    for (let f = 0; f < 140; f++) {
      const t = (f / 140) * animation.duration
      samplePose(compiled, t, pose)
      poseSkeleton(skeleton, pose, posed, false)
      placeGroundFrame(ground.volume, animation, t, posed)
      partHeights(ground.volume, posed, heights)
      widen(seen.back, rise('pelvis', 'neck'))
      widen(seen.face, face())
      seen.chest = Math.max(seen.chest, heights[partIndex('trunk')]!)
      seen.pelvis = Math.max(seen.pelvis, at('pelvis')[1])
      for (const side of ['L', 'R']) seen.shin = Math.max(seen.shin, Math.abs(rise(`knee${side}`, `ankle${side}`)))
    }
    const report = `back ${seen.back.map((v) => v.toFixed(1))} face ${seen.face.map((v) => v.toFixed(1))} chest ${seen.chest.toFixed(3)} pelvis ${seen.pelvis.toFixed(3)} shin ${seen.shin.toFixed(1)}`
    if (id === 'crawl_hands_knees') {
      expect(Math.max(-seen.back[0]!, seen.back[1]!), `${name} back off level (${report})`).toBeLessThanOrEqual(BACK_LEVEL)
      expect(seen.face[0], `${name} face lowest (${report})`).toBeGreaterThanOrEqual(CREEP_FACE[0])
      expect(seen.face[1], `${name} face highest (${report})`).toBeLessThanOrEqual(CREEP_FACE[1])
    } else {
      expect(seen.chest, `${name} chest off the floor (${report})`).toBeLessThanOrEqual(LEOPARD.chest)
      const lying = groundOf(skeleton).posture('prone_rest').posed.position[J('pelvis') * 3 + 1]!
      expect(seen.pelvis - lying, `${name} hips over lying flat (${report}, lying ${lying.toFixed(3)})`).toBeLessThanOrEqual(LEOPARD.hipsOverLying)
      expect(seen.shin, `${name} steepest shin (${report})`).toBeLessThanOrEqual(LEOPARD.shinRise)
      expect(seen.face[0], `${name} face lowest (${report})`).toBeGreaterThanOrEqual(LEOPARD.face)
    }
  }, 120_000)
})
