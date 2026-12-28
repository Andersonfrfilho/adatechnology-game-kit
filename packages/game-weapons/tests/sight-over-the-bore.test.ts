import { describe, expect, it } from 'vitest'

import { ATTACHMENTS, WEAPONS, canFit } from '../src'

const catalogue = new Map(ATTACHMENTS.map((part) => [part.id, part]))
const sights = ATTACHMENTS.filter((part) => part.optic && part.mounts.includes('rail_left'))
const sided = WEAPONS.filter((def) => def.mounts?.some(({ kind }) => kind === 'rail_left'))

describe('a sight goes over the bore', () => {
  it('has sights and side rails to check', () => {
    expect(sights.length).toBeGreaterThan(4)
    expect(sided.length).toBeGreaterThan(4)
  })

  it.each(sided)('$id takes a sight on its side only by a mount made for it', (def) => {
    const isMadeForIt = def.mounts!.some(({ kind, interfaces }) => kind === 'rail_left' && interfaces.includes('ak_side'))
    for (const sight of sights) expect(canFit(def, sight, [], { catalogue, caliber: null }, 'rail_left').ok, sight.id).toBe(isMadeForIt)
  })
})
