import { describe, expect, it } from 'vitest'

import { createInventory } from '../src'
import { item } from './fixtures'

// a backpack of 30 L, 20 kg, inside 0.45 x 0.32 x 0.2 m
const BAG = { slots: 6, capacityKg: 20, capacityLitres: 30, inside: [0.45, 0.32, 0.2] as const }
const TV = item('tv', { weight: 12, size: [1, 0.68, 0.22] })
const SOFA = item('sofa', { weight: 45, size: [2, 0.85, 0.9] })
const BRICK = item('brick', { weight: 4.5, size: [0.2, 0.1, 0.06] })
const CAN = item('can', { weight: 0.4, size: [0.07, 0.11, 0.07] })
const catalog = new Map([TV, SOFA, BRICK, CAN].map((entry) => [entry.id, entry]))

describe('inventory.canTake', () => {
  it('refuses what is longer than the bag or heavier than it carries, whatever room is left', () => {
    const inventory = createInventory({ items: catalog, bag: BAG })
    expect(inventory.canTake({ itemId: 'tv' })).toEqual({ ok: false, reason: 'too_long' })
    expect(inventory.canTake({ itemId: 'sofa' }).ok).toBe(false)
    expect(inventory.canTake({ itemId: 'can' })).toEqual({ ok: true })
  })

  it('answers by what the bag already holds and changes nothing', () => {
    const inventory = createInventory({ items: catalog, bag: BAG })
    expect(inventory.canTake({ itemId: 'brick' }).ok).toBe(true)
    for (let i = 0; i < 4; i++) expect(inventory.take({ itemId: 'brick' }).ok).toBe(true)
    // 4 bricks are 18 kg: a fifth goes over the 20 kg the bag carries
    expect(inventory.canTake({ itemId: 'brick' })).toEqual({ ok: false, reason: 'too_heavy' })
    expect(inventory.canTake({ itemId: 'can' }).ok).toBe(true)
    expect(inventory.slots()).toHaveLength(4)
  })
})
