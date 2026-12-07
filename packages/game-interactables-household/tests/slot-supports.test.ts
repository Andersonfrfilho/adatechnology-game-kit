// What each stack of a container rests on (`SlotSpec.on`, docs/checklist-ajustes.md §5: the pantry's and the wardrobe's contents left in the air): measured by the
// assembly from the drawn pieces, written in the spec of every room that draws the object, so a host lets the stack fall once those parts are gone.
import { describe, expect, it } from 'vitest'

import { createHouseholdAssemblies, createRecorder } from '../src'
import { SLOT_REST_GAP } from '../src/assembly/supports'

const assemblies = createHouseholdAssemblies()
const holders = assemblies.household('en').types.filter((type) => (assemblies.assemble('en', type.id).spec.containers ?? []).some((container) => container.slots.length > 0))

describe('what every slot of the catalogue rests on', () => {
  it('there are pieces with containers to measure', () => {
    expect(holders.length).toBeGreaterThan(10)
  })

  it.each(holders.map((type) => [type.id]))('%s: every slot rests on parts of the object, the board right under it or the part it rides on', (type) => {
    const a = assemblies.assemble('en', type)
    const parts = new Set(a.destructible.parts.map((part) => part.id))
    const wrong: string[] = []
    for (const container of a.spec.containers ?? []) {
      container.slots.forEach((slot, index) => {
        const name = `${container.id}#${index}`
        if (!slot.on?.length) return void wrong.push(`${name}: nothing measured under it`)
        for (const id of slot.on) if (!parts.has(id)) wrong.push(`${name}: ${id} is no part of the object`)
        if (slot.part !== undefined) {
          if (slot.on.join() !== a.partIds.get(slot.part)) wrong.push(`${name}: rides ${slot.part} but rests on ${slot.on.join()}`)
          return
        }
        // a board it rests on reaches into its footprint with its top within the gap under it; a slot on other slots rests on what they rest on, lower down
        for (const id of slot.on) {
          const piece = a.pieces.find((p) => p.id === id)
          if (!piece) wrong.push(`${name}: ${id} is no piece of the body`)
          else if (piece.box[1] > slot.pos[1] || piece.box[0] > slot.pos[0] + slot.max[0] / 2 || piece.box[3] < slot.pos[0] - slot.max[0] / 2) wrong.push(`${name}: ${id} is not under it`)
        }
      })
    }
    expect(wrong).toEqual([])
  })

  it('the pantry and the wardrobe: each shelf carries the row on it, the lowest row the floor of the cabinet, never the plinth or the drawers under it', () => {
    const shelvesOf = (type: string): Array<{ y: number; on: string[] }> =>
      (assemblies.assemble('en', type).spec.containers ?? []).filter((container) => container.id === 'shelves').flatMap((container) => container.slots.map((slot) => ({ y: slot.pos[1], on: slot.on ?? [] })))
    for (const type of ['pantry', 'wardrobe']) {
      const a = assemblies.assemble('en', type)
      const rows = shelvesOf(type)
      expect(rows.length).toBeGreaterThan(4)
      for (const row of rows) {
        expect(row.on, `${type} row at ${row.y}`).toHaveLength(1)
        const board = a.pieces.find((piece) => piece.id === row.on[0])
        // the board's own top is where the row stands, not a board a hand lower
        expect(Math.abs((board?.box[4] ?? -1) - row.y), `${type} row at ${row.y} on ${row.on[0]}`).toBeLessThan(SLOT_REST_GAP)
      }
      // one board per level, as drawn
      expect(new Set(rows.map((row) => row.on[0])).size).toBe(new Set(rows.map((row) => row.y.toFixed(3))).size)
    }
  })

  it('the spec every room draws the object with carries the same supports', () => {
    for (const type of holders.map((t) => t.id)) {
      const a = assemblies.assemble('en', type)
      const drawn = assemblies.draw('en', type, createRecorder().api)
      expect((drawn.containers ?? []).map((container) => container.slots.map((slot) => slot.on)), type).toEqual((a.spec.containers ?? []).map((container) => container.slots.map((slot) => slot.on)))
    }
  })
})
