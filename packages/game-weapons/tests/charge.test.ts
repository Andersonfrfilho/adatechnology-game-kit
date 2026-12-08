import { describe, expect, it } from 'vitest'

import { BOW_CHARGE, THROW_CHARGE, bowShotOf, chargeShareOf, throwSpeedOf, thrownBladeBites } from '../src'

describe('hold to charge (owner, 2026-12-08): the longer it is held, the stronger, up to a cap', () => {
  const times = [0, 0.1, 0.2, 0.4, 0.6, 0.8, 0.9, 1, 1.5, 3]

  it('a throw: the speed grows with the time held and stops growing at the full wind-up', () => {
    const speeds = times.map((t) => throwSpeedOf(1.6, t))
    for (let i = 1; i < speeds.length; i++) expect(speeds[i]).toBeGreaterThanOrEqual(speeds[i - 1]!)
    expect(speeds[speeds.length - 1]).toBeCloseTo(throwSpeedOf(1.6, THROW_CHARGE.fullSeconds), 9)
    expect(throwSpeedOf(1.6, 0)).toBeLessThan(throwSpeedOf(1.6, THROW_CHARGE.fullSeconds) / 2)
  })

  it('a throw at full charge: a knife faster than an axe, both at a person’s speeds', () => {
    const knife = throwSpeedOf(0.3, 5)
    const axe = throwSpeedOf(1.6, 5)
    expect(knife).toBeGreaterThan(axe)
    expect(axe).toBeGreaterThan(8)
    expect(knife).toBeLessThan(20)
  })

  it('a bow: the energy grows with the draw held, capped at full draw; a quick loose is weak', () => {
    const shots = times.map((t) => bowShotOf(t))
    for (let i = 1; i < shots.length; i++) expect(shots[i]!.energy).toBeGreaterThanOrEqual(shots[i - 1]!.energy)
    expect(bowShotOf(10).energy).toBe(1)
    expect(bowShotOf(10).speed).toBe(1)
    expect(bowShotOf(0).energy).toBeCloseTo(BOW_CHARGE.flickShare, 9)
    expect(chargeShareOf(BOW_CHARGE.fullSeconds / 2, BOW_CHARGE)).toBeGreaterThan(BOW_CHARGE.flickShare)
  })

  it('a thrown blade bites wood edge first at one turn (a throwing axe at about 4 m), bounces off steel and off a flat landing', () => {
    const turn = 2 * Math.PI * THROW_CHARGE.armLength
    const axe = 0.5 * 1.6 * throwSpeedOf(1.6, 5) ** 2
    const softWood = { penetration: 9, slash: 1.5 }
    expect(thrownBladeBites({ distance: turn, energy: axe, ...softWood })).toBe(true)
    expect(turn).toBeGreaterThan(3.5)
    expect(turn).toBeLessThan(4.5)
    // half a turn on: the handle leads
    expect(thrownBladeBites({ distance: turn * 1.5, energy: axe, ...softWood })).toBe(false)
    expect(thrownBladeBites({ distance: turn, energy: axe, penetration: 110, slash: 0.1 })).toBe(false)
    // a weak toss does not sink in
    expect(thrownBladeBites({ distance: turn, energy: 5, ...softWood })).toBe(false)
  })
})
