import { describe, expect, it } from 'vitest'

import { ROLL_HEAD_CLEARANCE, groundOf } from '../src/skeleton/ground/index'
import { GROUND_PARTS, partHeights } from '../src/skeleton/ground/volume'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton } from '../src/skeleton/skeleton'

/**
 * The head in the forward and backward rolls (owner, 2026-12-20: "no rolamento, a cabeça da criança encosta no chão"): at the keys where the body goes over its shoulders the chin is on the chest (the
 * neck and the head at the end of their flexion) and the head is off the floor by `ROLL_HEAD_CLEARANCE` of the stature, the same share for a child, whose head is larger for its body, as for a man.
 * The head was 2 cm off the floor there (the solver's clear, in metres for every body) and 0 over the frames between the keys; this holds the keys.
 */
const BODIES = [
  ['man', buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))],
  ['child 6', buildSkeleton(bodyMeasuresOf({ stature: 1.17, sex: 'male', age: 6 }))],
  ['child 10', buildSkeleton(bodyMeasuresOf({ stature: 1.4, sex: 'male', age: 10 }))],
] as const

describe.each(BODIES)('the roll over the shoulders of "%s"', (_name, skeleton) => {
  const ground = groundOf(skeleton)
  const head = GROUND_PARTS.indexOf('head')
  for (const id of ['roll_over', 'roll_shoulders'] as const) {
    it(`${id}: the head is at least 2.4 % of the stature off the floor (the solver asks ${ROLL_HEAD_CLEARANCE * 100} %) and the chin is on the chest`, () => {
      const solved = ground.posture(id)
      const heights = new Float64Array(GROUND_PARTS.length)
      partHeights(ground.volume, solved.posed, heights)
      expect(heights[head]!).toBeGreaterThanOrEqual(0.024 * skeleton.measures.stature)
      expect(solved.angles['neck.flexion']).toBeCloseTo(30, 6)
      expect(solved.angles['head.flexion']).toBeCloseTo(15, 6)
      expect(solved.gap).toBeLessThanOrEqual(0.01)
    })
  }
})
