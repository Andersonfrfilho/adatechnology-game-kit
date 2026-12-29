import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '../src/index'

const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
const { min, max } = pure.limitsOf(body)
const past = (pose: Float64Array): string[] =>
  Array.from(pose, (value, slot) => (value > max[slot]! + 1e-6 || value < min[slot]! - 1e-6 ? `slot ${slot}: ${value.toFixed(1)} of ${min[slot]} to ${max[slot]}` : '')).filter(Boolean)

describe('how one that is bitten holds itself is in the range of its joints', () => {
  it.each([...pure.BITE_SITES, ...pure.SIDE_BITE_SITES, ...pure.BACK_BITE_SITES, 'calf'] as const)('%s', (site) => {
    for (const side of ['L', 'R'] as const) expect(past(pure.biteHoldOf(body, body, site, side, site === 'calf').victim)).toEqual([])
  })
  it.each([2, 3, 4])('held by %i of them', (count) => {
    expect(past(pure.packPoseOf(body, count))).toEqual([])
  })
})
