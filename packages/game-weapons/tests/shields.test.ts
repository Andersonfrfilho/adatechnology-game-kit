import { describe, expect, it } from 'vitest'

import { SHIELDS, bashEnergy, createArsenal, goesWithShield, shieldOf } from '../src'

/** Every shield of the catalogue has its whole contract (specs/regras/19-contrato-de-arma.md). */
const arsenal = createArsenal()

describe.each(Object.entries(SHIELDS))('shield %s', (id, shield) => {
  it('says its name, what it stops and where that was read', () => {
    expect(shield.name.en && shield.name['pt-BR'] && shield.source).toBeTruthy()
    expect(shield.protection.stops.length).toBeGreaterThan(0)
    expect(shield.protection.pierced.length).toBeGreaterThan(0)
  })

  it('has a view port inside the panel and a grip behind it with room for the fist', () => {
    expect(shield.viewPort.below).toBeGreaterThan(0.03)
    expect(shield.viewPort.below + shield.viewPort.height).toBeLessThan(shield.size.height / 2)
    const [x, y] = shield.grip.at
    // the fingers close round the bar between it and the panel
    expect(-x - shield.grip.half).toBeGreaterThan(0.055)
    expect(Math.abs(y) + shield.grip.length / 2).toBeLessThan(shield.size.height / 2)
    expect(shield.grip.length).toBeGreaterThan(0.11)
  })

  it('goes with the guns one hand works and with no other', () => {
    for (const weapon of ['beretta_92fs', 'colt_python']) expect(goesWithShield(arsenal, id, weapon), weapon).toBe(true)
    for (const weapon of ['ak_74', 'remington_870', 'nothing_of_the_kind']) expect(goesWithShield(arsenal, id, weapon), weapon).toBe(false)
  })

  it('hangs from its sling lower than it is held, and strikes with its own mass', () => {
    expect(shield.sling).toBe(true)
    expect(shield.poses.hung.up).toBeLessThan(shield.poses.guard.up)
    for (const attack of shield.attacks) {
      expect(attack.back).toBeGreaterThan(0)
      expect(attack.lands).toBeGreaterThan(0)
      expect(attack.lands).toBeLessThan(1)
      expect(bashEnergy(shield, attack)).toBeGreaterThan(0.5 * shield.massKg * attack.speed ** 2)
    }
  })
})

it('no shield by another name', () => {
  expect(shieldOf('toString')).toBeNull()
})
