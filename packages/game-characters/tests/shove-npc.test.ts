import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** A body in a fight shoves the one pressed against it (owner, 2026-12-20): close (under 0.6 m), ahead, free, rested, not just after the last, and by chance. */
const READY = { distance: 0.5, bearing: 10, busy: false, since: 10, canAfford: true, roll: 0.1, temperament: 'fighter' } as const

describe('a fighter shoves the body pressed against it', () => {
  it('shoves when it is under 0.6 m from the other, ahead of it, free and rested', () => {
    expect(pure.SHOVE_NPC.closeBelow).toBe(0.6)
    expect(pure.npcWantsShove(READY)).toBe(true)
    expect(pure.npcWantsShove({ ...READY, temperament: 'untrained' })).toBe(true)
  })

  it('does not at striking range, behind it, mid-blow, just after a shove, out of breath or by a bad roll', () => {
    expect(pure.npcWantsShove({ ...READY, distance: 0.6 })).toBe(false)
    expect(pure.npcWantsShove({ ...READY, distance: 1.1 })).toBe(false)
    expect(pure.npcWantsShove({ ...READY, bearing: 80 })).toBe(false)
    expect(pure.npcWantsShove({ ...READY, bearing: -170 })).toBe(false)
    expect(pure.npcWantsShove({ ...READY, busy: true })).toBe(false)
    expect(pure.npcWantsShove({ ...READY, since: pure.SHOVE_NPC.cooldown - 0.1 })).toBe(false)
    expect(pure.npcWantsShove({ ...READY, canAfford: false })).toBe(false)
    expect(pure.npcWantsShove({ ...READY, roll: pure.SHOVE_NPC.chance })).toBe(false)
    expect(pure.npcWantsShove({ ...READY, temperament: 'other' })).toBe(false)
  })

  it('over a seeded run of decisions pressed against the other, it shoves now and then, never twice within the cooldown', () => {
    let seed = 12345
    const roll = (): number => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    let since = 100
    const shoves: number[] = []
    for (let step = 0; step < 600; step++) {
      const time = step * 0.25
      since += 0.25
      if (pure.npcWantsShove({ ...READY, since, roll: roll() })) {
        shoves.push(time)
        since = 0
      }
    }
    expect(shoves.length).toBeGreaterThan(5)
    for (let k = 1; k < shoves.length; k++) expect(shoves[k]! - shoves[k - 1]!).toBeGreaterThanOrEqual(pure.SHOVE_NPC.cooldown)
  })

  it('gives its shove the body\'s own push: a fighter\'s as firm as the player\'s, an untrained one\'s weaker, a light body moved more', () => {
    const energy = (impulse: number, mass: number): number => pure.shoveEnergyOf(impulse, mass)
    expect(pure.SHOVE_NPC.impulse.untrained).toBeLessThan(pure.SHOVE_NPC.impulse.fighter)
    expect(energy(pure.SHOVE_NPC.impulse.fighter, 75)).toBeGreaterThan(energy(pure.SHOVE_NPC.impulse.untrained, 75))
    // a shove from a fighter fells a body at ease and staggers one in guard
    const push = energy(pure.SHOVE_NPC.impulse.fighter, 75)
    expect(pure.shoveOutcomeOf(push, [0, -1], { base: 'standing', tiredness: 0 }).kind).toBe('fall')
    expect(pure.shoveOutcomeOf(push, [0, -1], { base: 'guard', tiredness: 0 }).kind).toBe('stagger')
    // an untrained shove against a braced body stands firm
    expect(pure.shoveOutcomeOf(energy(pure.SHOVE_NPC.impulse.untrained, 90), [0, -1], { base: 'guard', tiredness: 0 }).kind).toBe('resist')
  })

  it('rounds a way to eight sectors and back', () => {
    expect(pure.shoveSectorOf([0, 1])).toBe(0)
    expect(pure.shoveSectorOf([0, -1])).toBe(4)
    expect(pure.shoveSectorOf([1, 0])).toBe(2)
    expect(pure.shoveSectorOf([-1, 0])).toBe(6)
    expect(pure.shoveSectorOf([0.1, -1])).toBe(4)
    expect(pure.shoveSectorWay(4)[1]).toBeCloseTo(-1, 9)
    for (let k = 0; k < pure.SHOVE_SECTORS; k++) expect(pure.shoveSectorOf(pure.shoveSectorWay(k))).toBe(k)
  })
})
