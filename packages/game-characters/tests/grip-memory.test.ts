import { describe, expect, it } from 'vitest'

import { skeleton } from '../src'

const { bodyMeasuresOf, buildSkeleton, digitTo, readGrips, writeGrips } = skeleton
const body = (stature: number) => buildSkeleton(bodyMeasuresOf({ sex: 'male', stature, age: 30 }))
const block = { center: [0.03, -0.03, 0], half: [0.02, 0.01, 0.03], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] } as const
const POINT = { digit: 'index', at: [0.06, -0.03, -0.02] } as const

describe('the grips solved before', () => {
  it('answers what was asked before of a body alike, and solves it for another body, side or tool', () => {
    const first = digitTo(body(1.75), 'R', POINT, [block])
    expect(digitTo(body(1.75), 'R', POINT, [block])).toBe(first)
    expect(digitTo(body(1.6), 'R', POINT, [block])).not.toBe(first)
    expect(digitTo(body(1.75), 'L', POINT, [block])).not.toBe(first)
    expect(digitTo(body(1.75), 'R', POINT, [{ ...block, half: [0.02, 0.012, 0.03] }])).not.toBe(first)
  })

  it('is the same question a rounding of the last bit away, and another a hundredth of a millimetre away', () => {
    const first = digitTo(body(1.75), 'R', POINT, [block])
    const moved = (by: number) => digitTo(body(1.75), 'R', { ...POINT, at: [0.06 + by, -0.03, -0.02] }, [block])
    expect(moved(1e-16)).toBe(first)
    expect(moved(1e-5)).not.toBe(first)
  })

  it('writes and reads them back as they were', () => {
    const first = digitTo(body(1.75), 'R', POINT, [block])
    readGrips(writeGrips())
    const again = digitTo(body(1.75), 'R', POINT, [block])
    expect(again).not.toBe(first)
    expect(again).toEqual(first)
  })
})
