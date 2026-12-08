import { describe, expect, it } from 'vitest'

import { MATERIALS, PENETRATION_REFERENCE, contactDepthMm } from '../src'

// The same energy goes deeper through a smaller face (owner, 2026-12-08: a thrown knife sticks in soft wood): a round of the reference calibre is the table's own measure, and a
// point or an edge, whose face grows with the depth, sinks where a blunt face of the same energy stops.

const material = (id: string) => {
  const def = MATERIALS.find((m) => m.id === id)
  if (!def) throw new Error(`no material ${id}`)
  return def
}

describe('penetration by the area of contact', () => {
  it('a round of the reference calibre goes as deep as the table says: energy over penetration', () => {
    const steel = material('steel')
    expect(contactDepthMm({ energy: 500, penetration: steel.penetration, shape: { lead: 'round', caliberMm: PENETRATION_REFERENCE.caliberMm } })).toBeCloseTo(500 / steel.penetration, 6)
  })

  it('a round of half the calibre, a quarter of the face, goes four times as deep', () => {
    const wood = material('wood_soft')
    const full = contactDepthMm({ energy: 100, penetration: wood.penetration, shape: { lead: 'round', caliberMm: 9 } })
    expect(contactDepthMm({ energy: 100, penetration: wood.penetration, shape: { lead: 'round', caliberMm: 4.5 } })).toBeCloseTo(full * 4, 6)
  })

  it('a wedge goes as the square root of the energy: four times the energy, twice as deep', () => {
    const shape = { lead: 'point', thicknessMm: 2, angleDeg: 30 } as const
    const one = contactDepthMm({ energy: 20, penetration: 9, shape })
    expect(contactDepthMm({ energy: 80, penetration: 9, shape })).toBeCloseTo(one * 2, 6)
  })

  it('a kitchen knife thrown point first (about 20 J) goes centimetres into soft wood, where the same energy on a 9 mm face goes a few millimetres', () => {
    const wood = material('wood_soft')
    const cut = wood.damageScale?.slash ?? 1
    const point = contactDepthMm({ energy: 20, penetration: wood.penetration, shape: { lead: 'point', thicknessMm: 2, angleDeg: 30 }, cut })
    const blunt = contactDepthMm({ energy: 20, penetration: wood.penetration, shape: { lead: 'round', caliberMm: 9 } })
    expect(blunt).toBeLessThan(3)
    expect(point).toBeGreaterThan(15)
    expect(point).toBeLessThan(60)
  })

  it('a wider edge spreads the same energy: a longer edge meeting the stuff goes less deep', () => {
    const short = contactDepthMm({ energy: 60, penetration: 14, shape: { lead: 'edge', lengthMm: 30, angleDeg: 25 } })
    const long = contactDepthMm({ energy: 60, penetration: 14, shape: { lead: 'edge', lengthMm: 120, angleDeg: 25 } })
    expect(long).toBeCloseTo(short / 2, 6)
  })

  it('no energy, or a stuff that does not part, takes nothing in', () => {
    expect(contactDepthMm({ energy: 0, penetration: 9, shape: { lead: 'point', thicknessMm: 2, angleDeg: 30 } })).toBe(0)
    expect(contactDepthMm({ energy: 20, penetration: 9, shape: { lead: 'point', thicknessMm: 2, angleDeg: 30 }, cut: 0 })).toBe(0)
  })
})
