import { describe, expect, it } from 'vitest'

import { IMPACT_DEFAULTS, PEDESTRIAN_DEFAULTS, createContactLatch, createImpactTracker, facesWithin } from '../src'

describe('the contact latch (a new touch bumps once)', () => {
  const numbers = { pairCooldown: 1.5, releaseGap: 0.12 }
  it('bumps on the first touch, not again while the pair keeps touching', () => {
    const latch = createContactLatch(numbers)
    expect(latch.touch('a', 0.4, 0.5, 0)).toBe('fresh')
    expect(latch.touch('a', 0.45, 0.5, 0.1)).toBeNull()
    // out of reach but within the release gap: still touching
    expect(latch.touch('a', 0.55, 0.5, 0.2)).toBeNull()
    expect(latch.touch('a', 0.45, 0.5, 0.3)).toBeNull()
  })
  it('a second touch after the pair parted bumps only past the cooldown counted from the last touch', () => {
    const latch = createContactLatch(numbers)
    expect(latch.touch('a', 0.4, 0.5, 0)).toBe('fresh')
    expect(latch.touch('a', 0.45, 0.5, 1)).toBeNull()
    // parted (beyond the gap), back 1.2 s after the last touch: within the cooldown
    expect(latch.touch('a', 0.7, 0.5, 1.1)).toBeNull()
    expect(latch.touch('a', 0.45, 0.5, 2.2)).toBeNull()
    // parted again, back 1.6 s after that touch
    expect(latch.touch('a', 0.7, 0.5, 2.3)).toBeNull()
    expect(latch.touch('a', 0.45, 0.5, 3.8)).toBe('fresh')
  })
  it('release and keep forget a pair: its next touch is a new one', () => {
    const latch = createContactLatch(numbers)
    expect(latch.touch('a', 0.4, 0.5, 0)).toBe('fresh')
    expect(latch.touch('b', 0.4, 0.5, 0)).toBe('fresh')
    latch.release('a')
    latch.keep((key) => key !== 'b')
    expect(latch.touch('a', 0.4, 0.5, 2)).toBe('fresh')
    expect(latch.touch('b', 0.4, 0.5, 0.1)).toBe('fresh')
  })
  it('the flow reads its pairs with the same numbers (`PEDESTRIAN_DEFAULTS`)', () => {
    const latch = createContactLatch(PEDESTRIAN_DEFAULTS)
    expect(latch.touch('x', 0.3, 0.5, 0)).toBe('fresh')
    expect(latch.touch('x', 0.3, 0.5, PEDESTRIAN_DEFAULTS.pairCooldown / 2)).toBeNull()
  })
})

describe('the impact tracker', () => {
  it('follows a run, and keeps the speed it arrived with for a while after it stops', () => {
    const tracker = createImpactTracker()
    const dt = 1 / 60
    let x = 0
    tracker.step(x, 0, dt)
    for (let i = 0; i < 60; i++) tracker.step((x += 4 * dt), 0, dt)
    expect(tracker.velocity[0]).toBeGreaterThan(3.9)
    expect(tracker.impact[0]).toBeGreaterThan(3.9)
    // stopped by a body: the velocity drops at once, the impact the bump reads falls slowly
    for (let i = 0; i < 6; i++) tracker.step(x, 0, dt)
    expect(tracker.velocity[0]).toBeLessThan(2)
    expect(tracker.impact[0]).toBeGreaterThan(3)
  })
  it('a jump of the place (over `teleport` in a frame) is no speed', () => {
    const tracker = createImpactTracker()
    tracker.step(0, 0, 1 / 60)
    tracker.step(IMPACT_DEFAULTS.teleport + 0.1, 0, 1 / 60)
    expect(tracker.velocity).toEqual([0, 0])
    expect(tracker.impact).toEqual([0, 0])
    // with no teleport limit (the street's) the same jump is a speed
    const street = createImpactTracker({ ...IMPACT_DEFAULTS, teleport: Infinity })
    street.step(0, 0, 1 / 60)
    street.step(IMPACT_DEFAULTS.teleport + 0.1, 0, 1 / 60)
    expect(street.velocity[0]).toBeGreaterThan(1)
  })
})

describe('facesWithin', () => {
  it('reads the front within the angle, not the back', () => {
    // facing +z
    expect(facesWithin(0, [0, 0], [0, 1], Math.PI / 3)).toBe(true)
    expect(facesWithin(0, [0, 0], [1, 1], Math.PI / 3)).toBe(true)
    expect(facesWithin(0, [0, 0], [1, 0], Math.PI / 3)).toBe(false)
    expect(facesWithin(0, [0, 0], [0, -1], Math.PI / 3)).toBe(false)
    // facing +x
    expect(facesWithin(Math.PI / 2, [0, 0], [1, 0.2], Math.PI / 3)).toBe(true)
    expect(facesWithin(0, [0, 0], [0, 0], 0.1)).toBe(true)
  })
})
