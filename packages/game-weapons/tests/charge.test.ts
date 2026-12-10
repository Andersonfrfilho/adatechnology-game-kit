import { describe, expect, it } from 'vitest'

import { BLADE_BITE, BOW_CHARGE, MELEE_GRIPS, THROW_CHARGE, WEAPONS, bowHoldingN, bowLaunchSpeed, bowShotOf, chargeShareOf, createArsenal, throwSpeedOf, thrownBladeBites } from '../src'
import type { Shot } from '../src'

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

  it('a bow drawn with a tired arm that let the string creep forward loses the energy of the draw it gave back (a spring: the square of the draw)', () => {
    expect(bowShotOf(10, BOW_CHARGE, 0.8).energy).toBeCloseTo(0.64, 9)
    expect(bowShotOf(10, BOW_CHARGE, 0.8).speed).toBeCloseTo(0.8, 9)
    expect(bowShotOf(10, BOW_CHARGE, 1).energy).toBe(1)
  })

  it('every bow carries its draw weight, and the arm holds what the cams do not let off', () => {
    const bows = WEAPONS.filter((weapon) => weapon.category === 'bow')
    expect(bows.length).toBeGreaterThan(0)
    for (const bow of bows) expect(bow.bowDraw, bow.id).toBeDefined()
    const byId = (id: string): number => bowHoldingN(WEAPONS.find((weapon) => weapon.id === id)?.bowDraw)
    expect(byId('recurve_bow')).toBeCloseTo(178, 6)
    expect(byId('bow_compound')).toBeLessThan(byId('recurve_bow') / 2)
    expect(bowHoldingN(undefined)).toBe(0)
  })

  it('a thrown blade bites when its edge leads, the stuff is cut by a blade and it goes in deep enough; bounces off steel, off a flat landing and when it barely marks', () => {
    const turn = 2 * Math.PI * THROW_CHARGE.armLength
    const softWood = { slash: 1.5 }
    expect(thrownBladeBites({ distance: turn, depthMm: 20, ...softWood })).toBe(true)
    expect(turn).toBeGreaterThan(3.5)
    expect(turn).toBeLessThan(4.5)
    // half a turn on: the handle leads
    expect(thrownBladeBites({ distance: turn * 1.5, depthMm: 20, ...softWood })).toBe(false)
    // a blade does not cut steel, however deep the numbers say
    expect(thrownBladeBites({ distance: turn, depthMm: 20, slash: 0.1 })).toBe(false)
    // a weak toss only marks it
    expect(thrownBladeBites({ distance: turn, depthMm: BLADE_BITE.holdDepthMm / 2, ...softWood })).toBe(false)
  })

  it('every throwable blade says what of it meets the stuff first', () => {
    for (const [id, grip] of Object.entries(MELEE_GRIPS)) if (grip.throwable) expect(grip.contact, `${id}: a throwable blade has its point or edge`).toBeDefined()
  })
})

describe('a bow sets the speed of its arrow: the energy its draw stores, less what moves the bow, in the arrow', () => {
  const arsenal = createArsenal({ rules: { faults: false } })
  /** The round a bow looses at full draw, level from the shoulder. */
  const shotOf = (id: string): Shot => {
    const weapon = arsenal.create(id)
    weapon.update(5)
    const shot = weapon.trigger([0, 1.6, 0], [1, 0, 0], 1 / 60, false).shots[0]
    if (!shot) throw new Error(`no shot from ${id}`)
    return shot
  }

  it('a 40 lb recurve looses a 25 g arrow at 55 to 60 m/s, a 60 lb compound the same arrow at about 90 m/s', () => {
    const recurve = shotOf('recurve_bow')
    const compound = shotOf('bow_compound')
    expect(recurve.caliberId, 'the same arrow').toBe(compound.caliberId)
    expect(recurve.speed).toBeGreaterThanOrEqual(55)
    expect(recurve.speed).toBeLessThanOrEqual(60)
    expect(compound.speed).toBeGreaterThanOrEqual(85)
    expect(compound.speed).toBeLessThanOrEqual(95)
  })

  it('the speed is the draw\'s stored energy in the arrow: a heavier arrow leaves slower, with the same energy', () => {
    const draw = arsenal.weapons.get('recurve_bow')!.bowDraw!
    const light = bowLaunchSpeed(draw, 20)
    const heavy = bowLaunchSpeed(draw, 30)
    expect(heavy).toBeLessThan(light)
    expect(0.5 * 0.03 * heavy ** 2).toBeCloseTo(0.5 * 0.02 * light ** 2, 9)
    expect(0.5 * 0.02 * light ** 2).toBeCloseTo(draw.peakN * draw.strokeM * draw.storage * draw.efficiency, 9)
  })
})
