import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '../src/index'

const BODIES = [[1.88, 'male'], [1.76, 'male'], [1.6, 'female']] as const

describe('a body hidden behind a low wall', () => {
  for (const [stature, sex] of BODIES) {
    const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build: 1 }))
    for (const wall of [0.9, 0.95, 1.1]) {
      for (const side of ['L', 'R'] as const) {
        it(`${stature} m behind ${wall} m, ${side} shoulder to it: the head under its top, a knee and both feet on the floor, the weight between them`, () => {
          const { pose, top, aside } = pure.coverPoseOf(body, wall, side)
          const posed = pure.createPosedSkeleton(body)
          pure.poseSkeleton(body, pose, posed, true)
          const at = (joint: string, n: number): number => posed.position[body.index.get(joint)! * 3 + n]!
          const [near, far] = side === 'L' ? ['L', 'R'] : ['R', 'L']
          const weight = 0.55 * at('pelvis', 2) + 0.33 * at('thoracic', 2) + 0.12 * at('head', 2)
          if (process.env.SHOW) console.log('C', stature, wall, side, 'top', top.toFixed(3), 'aside', aside.toFixed(2), 'pelvis', at('pelvis', 1).toFixed(2), 'knee', at(`knee${near}`, 1).toFixed(3), 'toes', at('toesL', 1).toFixed(3), at('toesR', 1).toFixed(3), 'heel', at(`ankle${far}`, 1).toFixed(2), 'z', weight.toFixed(2), at(`toes${near}`, 2).toFixed(2), at(`ankle${far}`, 2).toFixed(2), 'clamped', posed.clamped.reduce((a, b) => a + b, 0))
          expect(aside).toBeGreaterThan(0.15)
          expect(aside).toBeLessThan(0.45)
          expect(top).toBeLessThan(wall - 0.03)
          // one knee on the floor, both feet on it, the weight between them
          expect(Math.abs(at(`knee${near}`, 1) - 0.055)).toBeLessThan(0.02)
          expect(Math.abs(at('toesL', 1) - at('toesR', 1))).toBeLessThan(0.02)
          expect(weight).toBeGreaterThan(at(`toes${near}`, 2))
          expect(weight).toBeLessThan(at(`ankle${far}`, 2) + 0.03)
        })
      }
    }
  }
})
