import { expect, it } from 'vitest'

import { createArmIk } from '../src/skeleton/arm-ik'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose } from '../src/skeleton/skeleton'

/**
 * An arm told to forget (`ArmIk.reset`) is a new arm: a shove at a body right behind came out with the hand 2 cm ahead of the chest instead of 10 after another shove, and right on its own, because the posture the
 * solver was to try next outlived the reset.
 */
it('an arm that was reset answers as one just made, whatever it reached for before', () => {
  const skeleton = buildSkeleton(bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
  const shoulder = skeleton.index.get('shoulderR')! * 3
  const turn = new Float64Array([0, 0, 0, 1])
  const at = (x: number, y: number, z: number): Float64Array => new Float64Array([skeleton.reference[shoulder]! + x, skeleton.reference[shoulder + 1]! + y, skeleton.reference[shoulder + 2]! + z])
  // behind the back, across the chest and overhead, the hand turned as it cannot be: each leaves the solver looking for another posture
  const HARD = [at(0.1, 0.1, -0.5), at(0.6, 0, -0.2), at(-0.1, 0.5, -0.4), at(0.5, -0.4, -0.3)]
  const answers = (ik: ReturnType<typeof createArmIk>): number[] => {
    const out: number[] = []
    for (const target of HARD) {
      const pose = createPose(skeleton)
      for (let i = 0; i < 9; i++) ik.solve(pose, target, turn)
      out.push(...pose)
    }
    return out
  }
  const fresh = answers(createArmIk(skeleton, 'R'))
  for (let before = 1; before <= HARD.length; before++) {
    const ik = createArmIk(skeleton, 'R')
    const pose = createPose(skeleton)
    for (const target of HARD.slice(0, before)) for (let i = 0; i < 5 + before; i++) ik.solve(pose, target, turn)
    ik.reset()
    expect(answers(ik), `after ${before} others`).toEqual(fresh)
  }
})
