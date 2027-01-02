import { describe, expect, it } from 'vitest'

import { houseOf, planOf } from './helpers/houses'
import { interactives } from './helpers/interactives'

/**
 * What the interactables kit draws on the lot (a barbecue, a laundry tub, a kennel, a meter box, a clothes line, a bin, a mailbox) is drawn with no piece of the house
 * unless the bridge makes one (CLAUDE.md §16 and §17): the merged faces then belong to nobody, a shot goes through them and a blast does not move them. Every kit object
 * of the lot is a piece of the house, of the material and the mass its type's one assembly gives, and held by the ground (or the wall it is screwed to).
 */
const CASES = [
  ['casaA', 1],
  ['casaA', 2],
  ['sobrado', 1],
  ['media_terrea_moderna', 1],
] as const

/** The gas cylinder is a piece of its own (the bridge's), and a conduit run is a wire with no body: it is cut through its pole, not shot. */
const BODYLESS = new Set(['gas_bottle', 'conduit_run'])

/** The lot objects a house of this kit must have as pieces: what a barbecue, a laundry tub, a kennel and a meter box are named by their types. */
const EXPECTED = ['bbq', 'utility_sink', 'dog_house', 'power_meter'] as const

describe('the kit objects of the lot are pieces of the house', () => {
  it.each(CASES)('%s seed %i: every kit object outside has a piece with a material and a mass, and none comes loose', (template, seed) => {
    const { house } = houseOf(planOf(template, seed), { interactives }, { quality: 'game' })
    const lot = [...house.interactives!.entries.values()].filter((entry) => entry.floor < 0 && !BODYLESS.has(entry.type))
    expect(lot.length).toBeGreaterThan(0)
    const missing = lot.filter((entry) => !house.structure.byId.has(`lot_object:${entry.type}:${entry.id}`)).map((entry) => `${entry.type}:${entry.id}`)
    expect(missing).toEqual([])
    for (const entry of lot) {
      const part = house.structure.byId.get(`lot_object:${entry.type}:${entry.id}`)!
      expect(part.material).toBeTruthy()
      expect(part.mass).toBeGreaterThan(0)
      expect(house.structure.unheld).not.toContain(part.id)
    }
  })

  it('the barbecue, the laundry tub, the kennel and the meter box of the houses room are among them', () => {
    const types = new Set<string>()
    for (const [template, seed] of CASES) {
      const { house } = houseOf(planOf(template, seed), { interactives }, { quality: 'game' })
      for (const entry of house.interactives!.entries.values()) if (entry.floor < 0) types.add(entry.type)
    }
    for (const type of EXPECTED) expect([...types]).toContain(type)
  })
})
