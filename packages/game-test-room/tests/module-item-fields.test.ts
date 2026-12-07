import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { TestableItem } from '@adatechnology/game-contracts'

import { roomItemOf } from '../src/module-item'

// A field of the module's item the catalogue entry did not copy was lost to the room: the broom of the items area came without `supportGripDistance`, so the hands carried it by
// the sides of its head instead of the bar grip (owner's report G10-1, 2026-12-07). Every field the module declares reaches the entry, a new one included.
describe('the catalogue entry of a module item keeps every field the module declares', () => {
  it('each key of the module item is on the entry with its value (the builders narrowed to three.js)', () => {
    const item = {
      id: 'item_broom',
      name: 'Broom',
      build: () => new THREE.Group(),
      spec: { name: 'broom', parts: [], joints: [] },
      movable: true,
      pushable: false,
      slow: true,
      upright: true,
      supportGripDistance: 0.5,
      catalogId: 'broom',
      weapon: 'broom',
      tools: [],
      physical: { weightKg: 0.6, size: [0.3, 1.3, 0.06] },
      seats: [],
      ladders: [],
      pits: [],
      thumbnail: '<svg/>',
      thumbnailCredit: 'credit',
      animations: [],
    } as unknown as TestableItem
    const entry = roomItemOf(item, 'Items') as unknown as Record<string, unknown>
    const lost = Object.keys(item).filter((key) => key !== 'build' && entry[key] !== (item as unknown as Record<string, unknown>)[key])
    expect(lost).toEqual([])
    expect(entry.group).toBe('Items')
  })
})
