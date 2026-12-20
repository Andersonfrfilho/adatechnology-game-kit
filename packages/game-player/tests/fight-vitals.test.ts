import { describe, expect, it } from 'vitest'

import { FIGHT_VITALS_DEFAULTS, PLAYER_DEFAULTS, createFightVitals, deriveVitals, fightBlowOf } from '../src/index'

describe('fight vitals: health, stamina and stun of a body in a fist fight', () => {
  it('reuses the player body: the most health and stamina from the sheet, the melee costs and the stamina regeneration', () => {
    const vitals = createFightVitals()
    const derived = deriveVitals(PLAYER_DEFAULTS.attributes)
    expect(vitals.maxHealth).toBe(derived.maxHealth)
    expect(vitals.maxStamina).toBe(derived.maxStamina)
    expect(FIGHT_VITALS_DEFAULTS.cost.punch).toBe(PLAYER_DEFAULTS.numbers.meleeCostLight)
    expect(FIGHT_VITALS_DEFAULTS.cost.kick).toBe(PLAYER_DEFAULTS.numbers.meleeCostHeavy)
    expect(FIGHT_VITALS_DEFAULTS.regenStill).toBe(PLAYER_DEFAULTS.numbers.regenStill)
    // a stronger sheet carries more
    expect(createFightVitals({ attributes: { vigor: 8 } }).maxHealth).toBeGreaterThan(vitals.maxHealth)
  })

  it('takes health by where the blow lands and how hard: the face and the ribs most, a thigh least, a stronger blow more', () => {
    const at = (zone: 'head' | 'stomach' | 'ribs' | 'thigh', force = 1): number => createFightVitals().take({ zone, force, blocked: false }).damage
    expect(at('head')).toBeGreaterThan(at('stomach'))
    expect(at('ribs')).toBeGreaterThan(at('stomach'))
    expect(at('stomach')).toBeGreaterThan(at('thigh'))
    expect(at('head', 1)).toBeCloseTo(2 * at('head', 0.5), 9)
    // a blow to the stomach winds the body: it costs stamina
    const vitals = createFightVitals()
    vitals.take({ zone: 'stomach', force: 1, blocked: false })
    expect(vitals.state.stamina).toBeLessThan(vitals.maxStamina - 5)
  })

  it('a block absorbs almost all of a blow: its health, its stamina and its stun', () => {
    const open = createFightVitals().take({ zone: 'head', force: 1, blocked: false })
    const vitals = createFightVitals()
    const blocked = vitals.take({ zone: 'head', force: 1, blocked: true })
    expect(blocked.damage).toBeCloseTo(open.damage * (1 - FIGHT_VITALS_DEFAULTS.blockAbsorb), 9)
    expect(blocked.damage).toBeLessThan(0.2 * open.damage)
    expect(blocked.stun).toBeLessThan(0.15 * open.stun)
    expect(vitals.state.blocked).toBe(1)
    expect(vitals.state.taken).toBe(0)
  })

  it('throwing and blocking spend stamina; it comes back faster out of the fight, and a spent body tires: slower blows, a lower guard, no blow it cannot pay', () => {
    const vitals = createFightVitals()
    const full = vitals.state.stamina
    expect(vitals.spend('punch')).toBe(true)
    expect(vitals.spend('kick')).toBe(true)
    expect(vitals.spend('block')).toBe(true)
    expect(vitals.state.stamina).toBeCloseTo(full - 5 - 12 - 3, 9)
    expect(vitals.tiredness()).toBe(0)
    while (vitals.spend('punch'));
    expect(vitals.state.stamina).toBeLessThan(FIGHT_VITALS_DEFAULTS.cost.punch)
    expect(vitals.canAfford('punch')).toBe(false)
    expect(vitals.tiredness()).toBeGreaterThan(0.8)
    expect(vitals.speed()).toBeLessThan(0.75)
    expect(vitals.guard()).toBeLessThan(0.5)
    // back: 10 s in the fight bring less than 10 s out of it
    const spent = vitals.state.stamina
    vitals.step(10, true)
    const inFight = vitals.state.stamina - spent
    vitals.state.stamina = spent
    vitals.step(10, false)
    expect(vitals.state.stamina - spent).toBeGreaterThan(inFight)
    expect(inFight).toBeGreaterThan(0)
    vitals.step(60, false)
    expect(vitals.state.stamina).toBe(vitals.maxStamina)
    expect(vitals.tiredness()).toBe(0)
  })

  it('blows to the head in a row pile up stun and lay the body out (knockout by stun); the stun wears off when they stop', () => {
    const vitals = createFightVitals()
    const first = vitals.take({ zone: 'head', force: 0.8, blocked: false })
    vitals.step(0.8, true)
    const second = vitals.take({ zone: 'head', force: 0.8, blocked: false })
    // the second within the combination's seconds adds more than the first
    expect(second.stun).toBeCloseTo(first.stun * FIGHT_VITALS_DEFAULTS.comboFactor, 9)
    expect(vitals.state.knockedOut).toBe(false)
    vitals.step(0.8, true)
    const third = vitals.take({ zone: 'head', force: 1, blocked: false })
    expect(third.knockout).toBe('stun')
    expect(vitals.state.knockedOut).toBe(true)
    expect(vitals.state.cause).toBe('stun')
    // a body still up and left alone loses its stun
    const rested = createFightVitals()
    rested.take({ zone: 'head', force: 1, blocked: false })
    const stun = rested.state.stun
    rested.step(FIGHT_VITALS_DEFAULTS.stunHold + 2, true)
    expect(rested.state.stun).toBeLessThan(stun)
    // spread out, the same blows do not lay it out
    const spread = createFightVitals()
    for (let i = 0; i < 3; i++) {
      spread.take({ zone: 'head', force: 0.8, blocked: false })
      spread.step(4, true)
    }
    expect(spread.state.knockedOut).toBe(false)
  })

  it('no health left lays the body out (knockout by health), from blows to the body alone; it wakes with some of it back', () => {
    const vitals = createFightVitals()
    let blows = 0
    while (!vitals.state.knockedOut && blows < 100) {
      vitals.take({ zone: 'ribs', force: 1, blocked: false })
      blows++
    }
    expect(vitals.state.cause).toBe('health')
    expect(vitals.state.health).toBe(0)
    expect(blows).toBe(Math.ceil(vitals.maxHealth / FIGHT_VITALS_DEFAULTS.damage.ribs))
    // out, it spends nothing and gains nothing
    expect(vitals.spend('punch')).toBe(false)
    vitals.wake()
    expect(vitals.state.knockedOut).toBe(false)
    expect(vitals.state.stun).toBe(0)
    expect(vitals.state.health).toBeCloseTo(FIGHT_VITALS_DEFAULTS.wakeHealth * vitals.maxHealth, 9)
  })

  it('the pure blow changes nothing', () => {
    const vitals = createFightVitals()
    const before = { ...vitals.state }
    const result = fightBlowOf({ state: vitals.state, blow: { zone: 'head', force: 1, blocked: false } })
    expect(result.damage).toBeGreaterThan(0)
    expect(vitals.state).toEqual(before)
  })
})
