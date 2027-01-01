import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src'

const { DEMO_SEQUENCES, UNDEAD_CHARGES, UNDEAD_RUNS, compileSequence, createPose, createPosedSkeleton, buildSkeleton, bodyMeasuresOf, poseSkeleton, samplePose, standOf } = pure
const FRAMES = 60
const BODIES = [[1.76, 'male', 30], [1.95, 'male', 30], [1.6, 'female', 30], [1.5, 'female', 70]] as const

describe.each(BODIES)('the run of a dead body of %s m, %s, %s', (stature, sex, age) => {
  const body = buildSkeleton(bodyMeasuresOf({ stature, sex, age, build: 1 }))
  const at = (joint: string): number => body.index.get(joint)! * 3
  const framesOf = (id: string): Float64Array[] => {
    const compiled = compileSequence(body, DEMO_SEQUENCES.find((sequence) => sequence.id === id)!)
    const [pose, posed] = [createPose(body), createPosedSkeleton(body)]
    return Array.from({ length: FRAMES + 1 }, (_, k) => {
      samplePose(compiled, (k / FRAMES) * compiled.sequence.duration, pose)
      poseSkeleton(body, pose, posed, standOf(compiled.sequence))
      return Float64Array.from(posed.position)
    })
  }

  it.each(UNDEAD_RUNS.map(({ id }) => id))('%s: the speed leaves both arms behind it, loose, and the hips turn with the legs', (id) => {
    const frames = framesOf(id)
    const ahead = (one: string, other: string): number[] => frames.map((frame) => frame[at(one) + 2]! - frame[at(other) + 2]!)
    for (const side of ['L', 'R']) {
      const hand = ahead(`wrist${side}`, `shoulder${side}`)
      expect(Math.max(...hand), side).toBeLessThan(0.1)
      expect(hand.reduce((sum, v) => sum + v, 0) / hand.length, side).toBeLessThan(-0.15)
      expect(Math.max(...hand) - Math.min(...hand), side).toBeGreaterThan(0.04)
    }
    const [hips, feet] = [ahead('hipL', 'hipR'), ahead('kneeL', 'kneeR')]
    expect(Math.max(...hips) - Math.min(...hips)).toBeGreaterThan(0.06)
    // they keep it straight: the chest stays upright and square over them
    for (const frame of frames) {
      const [up, aside] = [frame[at('neck') + 1]! - frame[at('pelvis') + 1]!, frame[at('neck')]! - frame[at('pelvis')]!]
      expect(Math.abs(Math.atan2(aside, up)) * (180 / Math.PI)).toBeLessThan(8)
    }
    const shoulders = ahead('shoulderL', 'shoulderR')
    expect(Math.max(...shoulders) - Math.min(...shoulders)).toBeLessThan((Math.max(...hips) - Math.min(...hips)))
    // the hip of the leg that goes ahead goes with it
    expect(hips.reduce((sum, v, k) => sum + v * feet[k]!, 0)).toBeGreaterThan(0)
  })

  it.each([...UNDEAD_RUNS, ...UNDEAD_CHARGES].map(({ id }) => id))('%s: no foot snaps, the head is ahead of the hips, and it closes', (id) => {
    const frames = framesOf(id)
    const step = 0.6 / FRAMES
    for (let k = 1; k < frames.length; k++) {
      for (const joint of ['kneeL', 'kneeR', 'ankleL', 'ankleR', 'wristL', 'wristR']) {
        const [now, was] = [frames[k]!, frames[k - 1]!]
        const n = at(joint)
        // the foot that swings goes at most about twice as fast as the body it catches up with
        expect(Math.hypot(now[n]! - was[n]!, now[n + 1]! - was[n + 1]!, now[n + 2]! - was[n + 2]!) / step, `${joint} ${k}`).toBeLessThan(10)
      }
      expect(frames[k]![at('head') + 2]! - frames[k]![at('pelvis') + 2]!).toBeGreaterThan(0.1)
    }
    for (const joint of ['head', 'ankleL', 'ankleR', 'wristL', 'wristR']) for (let c = 0; c < 3; c++) expect(frames[0]![at(joint) + c]!).toBeCloseTo(frames[FRAMES]![at(joint) + c]!, 3)
  })
})

it('has no two runs of a pack alike', () => {
  expect(new Set(UNDEAD_RUNS.map(({ short, arms }) => `${short}${arms.L}${arms.R}`)).size).toBe(UNDEAD_RUNS.length)
})
