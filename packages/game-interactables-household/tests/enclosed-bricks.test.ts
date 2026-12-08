import { describe, expect, it } from 'vitest'

import { createHouseholdAssemblies, createRecorder, type HouseholdApi } from '../src'
import { MORTAR } from '../src/builders/mortar'
import { pack } from './helpers'

const assemblies = createHouseholdAssemblies()
const MASONRY = ['fireplace', 'bbq', 'gourmet_counter', 'gourmet_counter_small'] as const

/** The pieces and joints of each type as they were before the enclosed bricks were drawn hidden: what the physics holds must not change. */
const PHYSICS = { fireplace: [679, 1544], bbq: [484, 1110], gourmet_counter: [538, 1268], gourmet_counter_small: [305, 706] } as const

/** A host that records which static parts it was told to draw hidden (`HouseholdApi.hidden`) and how many boxes each part drew. */
function hidingHost(): { api: HouseholdApi; hidden: Map<string, readonly string[]>; boxes: Map<string, number> } {
  const hidden = new Map<string, readonly string[]>()
  const boxes = new Map<string, number>()
  let open: string | undefined
  const api: HouseholdApi = {
    part: (id, _pivot, _ry, draw) => {
      open = id
      draw()
      open = undefined
    },
    box: () => {
      if (open !== undefined) boxes.set(open, (boxes.get(open) ?? 0) + 1)
    },
    cylinder: () => {},
    plane: () => {},
    leaf: () => {},
    light: () => {},
    lathe: () => {},
    hidden: (part, revealedBy) => void hidden.set(part, revealedBy),
  }
  return { api, hidden, boxes }
}

describe('the bricks inside the masonry are drawn hidden but stay pieces', () => {
  it.each(MASONRY)('%s: the bricks every face of which lies against others are hidden, each with the bricks round it', (type) => {
    const assembly = assemblies.assemble('pt-BR', type)
    const enclosed = assembly.pieces.filter((piece) => piece.revealedBy)
    expect(enclosed.length).toBeGreaterThan(0)
    const ids = new Set(assembly.pieces.map((piece) => piece.id))
    for (const piece of enclosed) {
      expect(piece.material).toBe('brick')
      // a brick in running bond meets two over, two under and one on each other side at least
      expect(piece.revealedBy!.length, piece.id).toBeGreaterThanOrEqual(6)
      for (const id of piece.revealedBy!) expect(ids.has(id), `${piece.id} -> ${id}`).toBe(true)
    }
    const host = hidingHost()
    assemblies.draw('pt-BR', type, host.api)
    expect(host.hidden.size).toBe(enclosed.length)
    // a hidden brick is still drawn (in its own part, hidden), with its mortar (`HouseholdApi.filler`), so it can be shown when the wall opens
    for (const piece of enclosed) expect(host.boxes.get(piece.id), piece.id).toBe(2)
  })

  it.each(MASONRY)('%s: its physics is unchanged: the same pieces, joints and solids', (type) => {
    const { destructible } = assemblies.assemble('pt-BR', type)
    expect([destructible.parts.length, destructible.joints.length]).toEqual(PHYSICS[type])
    const enclosed = new Set(assemblies.assemble('pt-BR', type).pieces.filter((piece) => piece.revealedBy).map((piece) => piece.id))
    for (const part of destructible.parts.filter((p) => enclosed.has(p.id))) expect(part.solids?.length ?? 1, part.id).toBeGreaterThan(0)
  })

  it.each(MASONRY)('%s: a host that only draws leaves the enclosed bricks out', (type) => {
    const recorder = createRecorder()
    pack('br', 'pt-BR').build(type, { seed: 1 }, recorder.api)
    const enclosed = assemblies.assemble('pt-BR', type).pieces.filter((piece) => piece.revealedBy).length
    const all = assemblies.assemble('pt-BR', type).statics.filter((prim) => prim.fn === 'box').length
    // the mortar round each brick it draws is drawn too (`MORTAR`), never a block of the pieces
    expect(recorder.primitives.filter((prim) => prim.kind === 'box' && prim.color !== MORTAR).length).toBeLessThanOrEqual(all - enclosed)
  })
})
