import { describe, expect, it } from 'vitest'

import { HANDGUNS, WEAPONS } from '../src'
import type { FirearmAction, WeaponDef } from '../src'

/**
 * What a handgun must come with (`specs/regras/20-contrato-de-pistola.md`): a contract that agrees with itself and with the arsenal's numbers, and where it was read. What the drawing
 * and the hands make of it is tested beside them, in game-weapons-three, over this same list.
 */
type Handgun = WeaponDef & { readonly action: FirearmAction }
const isHandgun = (def: WeaponDef): def is Handgun => def.action.kind === 'firearm' && (def.category === 'pistol' || def.category === 'revolver')
const handguns = WEAPONS.filter(isHandgun)
const CASES = handguns.map((def) => ({ id: def.id, def, contract: HANDGUNS[def.id]! }))
/** Guns of the arsenal that are no maker's: there is nothing to read about them. */
const GENERIC = ['pistol_9mm', 'pistol_45', 'pistol_22', 'revolver_357', 'revolver_38']
/** Written from memory, still to be read in a manual. Only shrinks. */
const FROM_MEMORY = ['beretta_92fs', 'fn_five_seven', 'taurus_82', 'taurus_g2c', 'taurus_pt100']
/** What an ankle carries, metres and kilograms. */
const COMPACT = { length: 0.19, mass: 0.75 } as const

describe('a handgun comes in with its whole contract', () => {
  it('every one has a contract, and every contract a gun', () => {
    expect(handguns.length).toBeGreaterThan(20)
    expect(Object.keys(HANDGUNS).sort()).toEqual(handguns.map(({ id }) => id).sort())
  })

  it('says where it was read, but for those still from memory', () => {
    const unread = CASES.filter(({ id, contract }) => !contract.source && !GENERIC.includes(id)).map(({ id }) => id)
    expect(unread.sort()).toEqual(FROM_MEMORY)
  })

  it.each(CASES)('$id: the contract agrees with itself', ({ contract }) => {
    expect(contract.safe === null, 'a lever has a way to go, and only a lever').toBe(contract.safety === null)
    if (contract.decocker === 'safety') expect(contract.safety, 'its lever lowers the hammer: there is one').not.toBeNull()
    if (contract.ambidextrous) expect(contract.safety, 'on both sides: there is a lever').not.toBeNull()
    expect(contract.trigger === 'striker', 'a striker, and no hammer').toBe(contract.hammer === 'none')
    if (contract.trigger === 'single') expect(contract.ready, 'its trigger cannot raise the hammer').toBe('cocked')
    if (contract.trigger === 'striker') expect(contract.ready).toBe('down')
  })

  it.each(CASES)('$id: the contract agrees with the arsenal', ({ def, contract }) => {
    const { action, mass, dimensions } = def
    expect(contract.selector !== null, 'a lever to choose a burst, and a burst to choose').toBe((action.modes ?? []).includes('auto'))
    if (def.category === 'revolver') expect([contract.safety, contract.selector, contract.decocker]).toEqual([null, null, null])
    expect(action.magazine).toBeGreaterThan(0)
    if (GENERIC.includes(def.id)) return
    expect(dimensions?.length, 'its length').toBeGreaterThan(dimensions!.barrel!)
    expect(mass, 'no lighter in the hand than empty').toBeGreaterThanOrEqual(dimensions!.emptyMass!)
    expect(contract.size === 'compact').toBe(dimensions!.length! <= COMPACT.length && mass <= COMPACT.mass)
  })
})
