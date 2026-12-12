import { describe, expect, it } from 'vitest'

import { createHouseholdAssemblies, createRecorder } from '../src'
import { boxGap } from '../src/assembly/geometry'

const assemblies = createHouseholdAssemblies()
const types = assemblies.household('en').types.map((t) => t.id)
const holders = types.filter((type) => assemblies.assemble('en', type).statics.some((s) => s.key === 'water'))

describe('liquid in a vessel is part of the vessel, never a solid of its own (CLAUDE.md §12, §17)', () => {
  it('the catalogue has vessels that hold drawn water', () => {
    expect(holders).toEqual(expect.arrayContaining(['fountain', 'well']))
  })

  it.each(holders)('%s: no piece is made of water; each water drawn goes inside the one piece that holds it, and drains with the pieces round it', (type) => {
    const a = assemblies.assemble('en', type)
    const waters = a.statics.flatMap((s, i) => (s.key === 'water' ? [i] : []))
    expect(a.pieces.filter((p) => p.key === 'water' || p.indices.some((i) => waters.includes(i)))).toEqual([])
    const carried = a.pieces.flatMap((p) => p.liquid ?? [])
    expect([...carried].sort()).toEqual([...waters].sort())
    for (const piece of a.pieces) {
      for (const i of piece.liquid ?? []) {
        expect(boxGap(piece.box, a.statics[i].aabb), `${type}:${piece.id} holds water ${i}`).toBeLessThanOrEqual(0.025)
        expect(piece.liquidDrainParts ?? [piece.id]).toContain(piece.id)
      }
    }
    // the drawing puts the water inside the group of its vessel
    const recorder = createRecorder()
    assemblies.draw('en', type, recorder.api)
    for (const piece of a.pieces) {
      const drawn = (recorder.parts[piece.id]?.primitives ?? []).filter((p) => 'material' in p && p.material === 'water').length
      expect(drawn, `${type}:${piece.id}`).toBe((piece.liquid ?? []).length)
    }
  })

  it('fountain: cast concrete, two hollow bowls as the only vessels, none of its pieces is a slab of water', () => {
    const a = assemblies.assemble('en', 'fountain')
    const bowls = a.pieces.filter((p) => (p.liquid ?? []).length > 0)
    expect(bowls).toHaveLength(2)
    expect(a.destructible.parts.filter((p) => p.material === 'stone')).toEqual([])
    for (const bowl of bowls) {
      const part = a.destructible.parts.find((p) => p.id === bowl.id)!
      expect(part.material).toBe('concrete')
      expect(part.fill).toBeLessThan(0.5)
    }
    expect(a.destructible.parts.some((p) => p.shape.kind === 'box' && Math.min(...p.shape.size) <= 0.01 && p.material === 'concrete')).toBe(false)
  })
})
