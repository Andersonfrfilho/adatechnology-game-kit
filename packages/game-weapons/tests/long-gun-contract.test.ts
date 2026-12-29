import { describe, expect, it } from 'vitest'

import { WEAPONS } from '../src'
import { LONG_GUNS, type LongGunFact } from '../src/long-guns'

/** The 12 gauges still without their contract. Only shrinks. */
const PENDING_GUNS = [
  'aa_12',
  'benelli_m4',
  'boito_double_barrel',
  'franchi_spas_12',
  'kel_tec_ksg',
  'mossberg_500_cruiser',
  'saiga_12',
  'winchester_1887',
]
/** Facts of a contract still to be read in a manual or a maker's page. Only shrinks. */
const PENDING_FACTS: Readonly<Record<string, readonly LongGunFact[]>> = {
  remington_870: ['capacity', 'dimensions'],
  mossberg_500: ['dimensions'],
  mossberg_590: ['capacity', 'dimensions'],
}
const FACTS: readonly LongGunFact[] = ['capacity', 'dimensions', 'feed', 'loading', 'mechanism', 'release', 'safety']
/** Guns of the arsenal that are no maker's. */
const GENERIC = /^shotgun_/
const gauge12 = WEAPONS.filter(({ id, action }) => action.kind === 'firearm' && action.caliber.startsWith('12ga') && !GENERIC.test(id))

describe('every 12 gauge comes in with its whole contract', () => {
  it('has one, but for those still pending', () => {
    expect(gauge12.map(({ id }) => id).filter((id) => !LONG_GUNS[id]).sort()).toEqual(PENDING_GUNS)
    expect(Object.keys(LONG_GUNS).filter((id) => !gauge12.some((gun) => gun.id === id))).toEqual([])
  })

  it.each(Object.entries(LONG_GUNS))('%s says where each fact was read, but for the pending ones', (id, gun) => {
    expect(Object.keys(gun.sources).sort()).toEqual(FACTS)
    expect(FACTS.filter((fact) => gun.sources[fact] === null)).toEqual(PENDING_FACTS[id] ?? [])
    for (const source of Object.values(gun.sources)) if (source !== null) expect(source).toMatch(/^https:\/\//)
  })

  it.each(Object.entries(LONG_GUNS))('%s agrees with the arsenal', (id, gun) => {
    const def = gauge12.find((weapon) => weapon.id === id)!
    if (def.action.kind !== 'firearm') throw new Error(`${id} is no firearm`)
    expect(def.action.modes).toContain(gun.mechanism)
    expect(def.action.perRound, 'a tube is fed round by round').toBe(true)
    expect(def.action.magazine).toBeGreaterThan(0)
    expect(def.dimensions?.length).toBeGreaterThan(def.dimensions!.barrel!)
  })
})

// Owner, 2026-12-26: looking the gun over, seeing whether it is loaded, putting it away and bringing it back to the front are part of the contract of a long gun.
describe('the contract of a long gun', () => {
  it.each(Object.entries(LONG_GUNS))('%s says how it is looked over, checked and carried', (_id, gun) => {
    expect(gun.inspect.sides).toEqual(['ejection', 'loading'])
    expect(gun.check.through).toBe('ejection_port')
    // eased back far enough to see the chamber, never so far that the round is thrown out
    expect(gun.check.open).toBeGreaterThan(0.1)
    expect(gun.check.open).toBeLessThan(0.5)
    expect(gun.carry).toEqual({ sling: true, stowed: 'back', ready: 'front' })
  })

  it.each(Object.entries(LONG_GUNS))('%s: the safety is under the finger that gets to it, and the sling it hangs from comes on it', (id, gun) => {
    expect(gun.safety.finger).toBe(gun.safety.button === 'top_of_receiver' ? 'thumb' : 'index')
    expect(gauge12.find((weapon) => weapon.id === id)!.fitted).toContainEqual({ id: 'sling', mount: 'sling' })
  })
})
