import { describe, expect, it } from 'vitest'

import { cartridgeKg, createArsenal, magazineMass, MAGAZINES } from '../src'

const arsenal = createArsenal()

describe('the mass of a magazine has one source', () => {
  const taken = [...arsenal.weapons.values()].flatMap((def) => (def.action.kind === 'firearm' && def.mounts?.some((mount) => mount.kind === 'magazine') && arsenal.calibers.get(def.action.caliber)?.cartridge ? [{ def, caliber: def.action.caliber, rounds: def.action.magazine }] : []))

  it('has a figure for every magazine a firearm of the arsenal takes', () => {
    expect(taken.length).toBeGreaterThan(40)
    for (const { def, caliber, rounds } of taken) expect(MAGAZINES[`${caliber}_${rounds}`], `${def.id}: ${caliber} x ${rounds}`).toBeDefined()
  })

  it('says where each figure is from, and flags the ones no published figure was found for', () => {
    for (const [key, magazine] of Object.entries(MAGAZINES)) {
      expect(magazine.emptyKg, key).toBeGreaterThan(0.02)
      expect(magazine.emptyKg, key).toBeLessThan(0.6)
      expect(magazine.source.length, key).toBeGreaterThan(20)
      expect(magazine.estimated === true, `${key}: estimated exactly when the source says no figure was found`).toBe(magazine.source.startsWith('no published figure found'))
    }
    expect(Object.values(MAGAZINES).filter((magazine) => magazine.estimated !== true).length, 'the sourced ones (Glock 17 and 19, AKM, USGI aluminium STANAG)').toBeGreaterThanOrEqual(4)
  })

  it('reads the loaded mass as the empty magazine plus the cartridges of the calibre data', () => {
    const glock = arsenal.calibers.get('9x19')!
    const mass = arsenal.magazineMass('9x19', 17)!
    expect(mass.emptyKg).toBe(0.078)
    expect(mass.loadedKg).toBeCloseTo(0.078 + 17 * cartridgeKg(glock), 10)
    expect(magazineMass(glock, 17)).toEqual(mass)
    expect(arsenal.magazineMass('9x19', 999)).toBeUndefined()
  })
})
