import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it, vi } from 'vitest'

import { knownReachOf, reachOf } from '../src/test-area/mannequin-layout'

describe('the joint reach of a body', () => {
  it('is read once for a skeleton, however many times the area is opened before the answer comes', () => {
    const measures = pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30, build: 1, muscularity: 'medium' })
    const skeleton = pure.buildSkeleton(measures)
    const other = pure.buildSkeleton(measures)
    const read = vi.fn(() => 2)
    expect([reachOf(skeleton, read), reachOf(skeleton, read), reachOf(skeleton, read)]).toEqual([2, 2, 2])
    expect(read).toHaveBeenCalledTimes(1)
    expect(knownReachOf(skeleton)).toBe(2)
    reachOf(other, read)
    expect(read).toHaveBeenCalledTimes(2)
  })
})
