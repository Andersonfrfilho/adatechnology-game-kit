import { describe, expect, it } from 'vitest'

import { CALIBERS, HANDGUNS, WEAPONS } from '../src'
import type { CylinderFact, FirearmAction, WeaponDef } from '../src'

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
const FROM_MEMORY: readonly string[] = []
/** What an ankle carries, metres and kilograms. */
const COMPACT = { length: 0.19, mass: 0.75 } as const
const CYLINDER_FACTS: readonly CylinderFact[] = ['chambers', 'calibers', 'turns', 'latch', 'ejection']
/** Cylinder facts of the makers' revolvers that no manual read so far settles, as `id.fact`. Only shrinks. */
const CYLINDER_UNREAD: readonly string[] = [
  'sw_686.chambers', 'sw_686.turns', 'sw_686.ejection',
  'sw_model_29.turns', 'sw_model_29.ejection',
  'colt_python.turns', 'colt_python.ejection',
  'taurus_82.turns', 'taurus_82.ejection',
]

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

  it('a cylinder comes with a revolver, and only a revolver', () => {
    for (const { id, def, contract } of CASES) expect(contract.cylinder !== null, id).toBe(def.category === 'revolver')
  })

  it('the cylinder facts still to read are exactly the list', () => {
    const unread = CASES.filter(({ id, contract }) => contract.cylinder && !GENERIC.includes(id)).flatMap(({ id, contract }) =>
      CYLINDER_FACTS.filter((fact) => !contract.cylinder!.sources[fact]).map((fact) => `${id}.${fact}`),
    )
    expect(unread.sort()).toEqual([...CYLINDER_UNREAD].sort())
  })

  it('every cylinder source is a URL, with the page of the manual when there is one', () => {
    for (const { id, contract } of CASES) {
      for (const source of Object.values(contract.cylinder?.sources ?? {})) expect(source, id).toMatch(/^https:\/\/\S+( p\. \d+)?$/)
    }
  })

  it.each(CASES.filter(({ contract, id }) => contract.cylinder?.sources.calibers && !GENERIC.includes(id)))('$id: the calibres read agree with the arsenal', ({ def }) => {
    const calibers = [def.action.caliber, ...(def.action.acceptsCalibers ?? [])]
    const known = new Set(CALIBERS.map(({ id }) => id))
    for (const caliber of calibers) expect(known.has(caliber), caliber).toBe(true)
  })
})
