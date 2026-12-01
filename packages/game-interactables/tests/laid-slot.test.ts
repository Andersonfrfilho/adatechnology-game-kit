import { describe, expect, it } from 'vitest'

import { fitsSlot, laidSize } from '../src'
import type { ItemCatalog, SlotSpec } from '../src'

const ITEMS: ItemCatalog = { toothbrush: { id: 'toothbrush', category: 'hygiene', size: [0.02, 0.18, 0.02], weight: 0.02 } }

describe('an item laid on its side in a slot', () => {
  it('turns the height along the slot axis and stands the width or the depth up', () => {
    expect(laidSize([0.04, 0.18, 0.03], 'x')).toEqual([0.18, 0.04, 0.03])
    expect(laidSize([0.04, 0.18, 0.03], 'z')).toEqual([0.04, 0.03, 0.18])
    expect(laidSize([0.04, 0.18, 0.03], undefined)).toEqual([0.04, 0.18, 0.03])
  })

  it('fits a low slot only when laid down', () => {
    const low: SlotSpec = { pos: [0, 0, 0], max: [0.03, 0.03, 0.19] }
    expect(fitsSlot('toothbrush', low, ITEMS)).toBe(false)
    expect(fitsSlot('toothbrush', { ...low, lay: 'z' }, ITEMS)).toBe(true)
  })
})
