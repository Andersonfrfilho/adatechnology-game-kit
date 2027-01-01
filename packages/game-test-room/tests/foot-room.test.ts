import { describe, expect, it } from 'vitest'

import { createBlockedTest, type LocomotionContext } from '../src/locomotion'

/** What a foot asks the room for: a wall keeps it out, somebody standing or lying there does not (the feet of who strikes a body on the floor were drawn in from it). */
describe('the room for a foot', () => {
  const wall = (x: number): boolean => x > 1
  const body = (x: number): boolean => x < -1
  const test = createBlockedTest({ limit: 20, colliders: [], blockers: new Set([wall, body]), bodiedBlockers: new Set([wall]) } as unknown as LocomotionContext)
  const isObstructed = (x: number, kind: 'all' | 'solid' | 'bodiless'): boolean => test.obstructed(x, 0, 0.04, 0, kind)

  it('is not there in a wall', () => expect(isObstructed(2, 'solid')).toBe(true))
  it('is there where somebody is', () => expect(isObstructed(-2, 'solid')).toBe(false))
  it('leaves both in the way of a whole body', () => expect([isObstructed(2, 'all'), isObstructed(-2, 'all')]).toEqual([true, true]))
  it('leaves the wall to its own body where the world moves the feet', () => expect([isObstructed(2, 'bodiless'), isObstructed(-2, 'bodiless')]).toEqual([false, true]))
})
