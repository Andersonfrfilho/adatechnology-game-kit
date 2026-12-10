import { itemsFromArsenal } from '@adatechnology/game-items'
import type { ItemDef } from '@adatechnology/game-items'
import { createArsenal } from '@adatechnology/game-weapons'
import { describe, expect, it } from 'vitest'

import { GOODS_ITEMS } from '../src'

// The guard of the class "one real object, two catalogue items" (the bows, then the lighter and the extinguisher): the arsenal's items are made leaving out
// the weapons the goods already have an item of, and the whole catalogue is then checked for two items of one weapon, and for an arsenal item that is a goods item by another id.
const arsenal = createArsenal()
const weaponsWithItem = new Set(GOODS_ITEMS.flatMap((item) => (item.weapon === undefined ? [] : [item.weapon])))
const arsenalItems = itemsFromArsenal(arsenal, { weaponsWithItem }).items
const everyItem: readonly ItemDef[] = [...GOODS_ITEMS, ...arsenalItems]
const snake = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const PREFIXES = ['firearm_', 'throwable_', 'launcher_', 'fire_']

describe('one item per real object across the goods and the arsenal', () => {
  it('no two items of the catalogue describe the same weapon id', () => {
    const owners = new Map<string, string[]>()
    for (const item of everyItem) if (item.weapon !== undefined) owners.set(item.weapon, [...(owners.get(item.weapon) ?? []), item.id])
    expect([...owners].filter(([, ids]) => ids.length > 1)).toEqual([])
  })

  it('no item the arsenal makes has the id or the name of a goods item (`fire_lighter` of `lighter`, `fire_extinguisher` of `extinguisher`)', () => {
    const goodsIds = new Set(GOODS_ITEMS.map((item) => item.id))
    const clashes: string[] = []
    for (const item of arsenalItems) {
      const weapon = item.weapon === undefined ? undefined : arsenal.weapons.get(item.weapon)
      const names = new Set([item.id, ...PREFIXES.filter((prefix) => item.id.startsWith(prefix)).map((prefix) => item.id.slice(prefix.length)), ...(weapon ? [weapon.id, ...(weapon.name === undefined ? [] : [snake(weapon.name)])] : [])])
      for (const name of names) if (goodsIds.has(name)) clashes.push(`${item.id} ~ ${name}`)
    }
    expect(clashes).toEqual([])
  })

  it('a goods item linked to a weapon is that weapon: the weapon exists and its mass is the arsenal\'s', () => {
    for (const item of GOODS_ITEMS.filter((candidate) => candidate.weapon !== undefined && (candidate.id === 'lighter' || candidate.id === 'fire_extinguisher'))) {
      const weapon = arsenal.weapons.get(item.weapon!)
      expect(weapon, item.id).toBeDefined()
      expect(item.weight, item.id).toBe(weapon!.mass)
    }
  })
})
