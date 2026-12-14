import { describe, expect, it } from 'vitest'

import { lotWallFaults } from '../../../test-support/lot-wall-faults'
import type { LotPlan } from '../../../test-support/lot-wall-faults'
import { LOT_WALL_PILLAR_SPACING, STRUCTURAL_VIOLATION, buildStructure, toDestructibleSpec, validateStructure, woodFrameConstruction } from '../src'
import type { Structure, StructurePart } from '../src'
import { rectangularHouse } from './synthetic-plan'

const piece = (id: string, u0: number, v0: number, u1: number, v1: number, height: number) => ({ id, side: 'back', type: 'wall', height, thickness: 0.15, u0, v0, u1, v1 })

/** Two sides of a lot meeting at (12, 9), apart from the house. */
const corner = (height = 1.8) => [piece('m0', -3, 9, 12, 9, height), piece('m1', 12, -3, 12, 9, height)]

const built = (perimeter: ReturnType<typeof piece>[], options: Parameters<typeof rectangularHouse>[0] = {}): Structure => buildStructure({ ...rectangularHouse(options), lot: { perimeter } })

const faultsOf = (structure: Structure, perimeter: ReturnType<typeof piece>[]): string[] =>
  lotWallFaults({ structure, doors: [], lot: { perimeter, gates: [] } } as LotPlan<Structure>, LOT_WALL_PILLAR_SPACING)

const named = (structure: Structure, prefix: string): StructurePart[] => structure.parts.filter((p) => p.id.startsWith(prefix))
const codes = (structure: Structure): string[] => [...new Set(validateStructure(structure).map((v) => v.code))]

describe('the bored piles under the lot wall', () => {
  it.each([
    [1.8, 0.25, 1.5, 0.01],
    [2.2, 0.25, 1.7, 0.01],
    [2.4, 0.3, 1.8, 0.0125],
    [2.8, 0.3, 1.8, 0.0125],
  ])('a %f m wall stands on piles of %f x %f m', (height, diameter, length, bar) => {
    const house = built(corner(height))
    const pillars = named(house, 'lot_column_')
    const piles = named(house, 'lot_pile_')
    expect(piles).toHaveLength(pillars.length)
    for (const pillar of pillars) {
      const support = house.supports.find((s) => s.part === pillar.id)!
      const pile = piles.find((p) => p.id === support.on)!
      expect(pile.pile).toEqual({ diameter })
      expect(pile.y1 - pile.y0).toBeCloseTo(length, 2)
      expect(pile.bars).toEqual({ count: 4, diameter: bar })
      expect(pillar.bars).toEqual({ count: 4, diameter: bar })
      expect(house.supports.some((s) => s.part === pile.id && s.on === 'ground')).toBe(true)
    }
    expect(validateStructure(house)).toEqual([])
  })

  it('buries the piles as foundation, with the four bars of the pillar', () => {
    const specs = toDestructibleSpec(built(corner(2.8))).parts
    const pile = specs.find((p) => p.id.startsWith('lot_pile_'))!
    const pillar = specs.find((p) => p.id.startsWith('lot_column_'))!
    expect(pile.anchored).toBe(true)
    for (const spec of [pile, pillar]) {
      expect(spec.reinforcement!.diameter).toBe(0.0125)
      expect(spec.reinforcement!.spacing).toBeGreaterThanOrEqual(0.19)
    }
  })

  it('reproves a pillar without its pile, a short pile and thin steel', () => {
    const house = built(corner(2.2))
    const pile = named(house, 'lot_pile_')[0]!
    const changed = (patch: Partial<StructurePart>): Structure => ({ ...house, parts: house.parts.map((p) => (p.id === pile.id ? { ...p, ...patch } : p)) })
    const loose = { ...house, supports: house.supports.map((s) => (s.on === pile.id ? { ...s, on: 'ground' } : s)) }
    expect(codes(loose)).toContain(STRUCTURAL_VIOLATION.LOT_PILLAR_WITHOUT_PILE)
    expect(codes(changed({ y0: pile.y1 - 1.5 }))).toContain(STRUCTURAL_VIOLATION.LOT_PILE_BELOW_TABLE)
    expect(codes(changed({ pile: { diameter: 0.2 } }))).toContain(STRUCTURAL_VIOLATION.LOT_PILE_BELOW_TABLE)
    expect(codes(changed({ bars: { count: 4, diameter: 0.008 } }))).toContain(STRUCTURAL_VIOLATION.LOT_PILE_BELOW_TABLE)
  })

  it('reproves a wall higher than the table, with no pile taken by default', () => {
    const house = built(corner(3))
    expect(named(house, 'lot_pile_')).toEqual([])
    expect(codes(house)).toContain(STRUCTURAL_VIOLATION.LOT_WALL_HEIGHT_WITHOUT_PILE)
  })
})

describe('the corners of the lot wall', () => {
  it('fills no volume twice and keeps the corner confined', () => {
    for (const perimeter of [corner(), [...corner(), piece('m2', -3, 2, -3, 9, 1.8)], [piece('m0', -3, 9, 12, 9, 1.8), piece('m1', 5, 9, 5, 13, 1.8)]]) {
      const house = built(perimeter)
      expect(faultsOf(house, perimeter)).toEqual([])
      expect(validateStructure(house)).toEqual([])
    }
  })

  it('still asks for the pillar of a corner', () => {
    const house = built(corner())
    const at = (p: StructurePart): boolean => Math.abs((p.aabb[0] + p.aabb[2]) / 2 - 12) < 0.01 && Math.abs((p.aabb[1] + p.aabb[3]) / 2 - 9) < 0.01
    const gone = new Set(named(house, 'lot_column_').filter(at).map((p) => p.id))
    const bare = { ...house, parts: house.parts.filter((p) => !gone.has(p.id)), supports: house.supports.filter((s) => !gone.has(s.part) && !gone.has(s.on)) }
    expect(validateStructure(bare).filter((v) => v.code === STRUCTURAL_VIOLATION.CORNER_WITHOUT_PILLAR)).toHaveLength(2)
  })

  it('stops at the corner pillar of the house', () => {
    const perimeter = [piece('m0', -4, 0, 0, 0, 1.8)]
    for (const construction of [undefined, woodFrameConstruction()]) {
      const house = built(perimeter, construction ? { construction } : {})
      expect(faultsOf(house, perimeter)).toEqual([])
    }
  })
})

describe('what the validator asks of a pillar of the lot wall', () => {
  it('reproves a pile that does not come up to the foot of its pillar', () => {
    const house = built(corner())
    const pile = named(house, 'lot_pile_')[0]!
    const sunk = { ...house, parts: house.parts.map((p) => (p.id === pile.id ? { ...p, y0: p.y0 - 0.3, y1: p.y1 - 0.3 } : p)) }
    expect(codes(sunk)).toContain(STRUCTURAL_VIOLATION.LOT_PILLAR_WITHOUT_PILE)
  })

  it('takes the narrow bearing of a bond beam only at a corner', () => {
    const house = built(corner())
    const wall = named(house, 'lot_wall_m0')[0]!
    const beam = house.supports.find((s) => s.on === wall.id && s.part.startsWith('lot_bond_beam_'))!.part
    const pillars = named(house, 'lot_column_')
    const onBeam = house.supports.filter((s) => s.part === beam && s.on.startsWith('lot_column_')).map((s) => pillars.find((p) => p.id === s.on)!)
    // the beam moved aside until 2 cm of it are over its pillars
    const q0 = Math.max(...onBeam.map((p) => p.aabb[3])) - 0.02
    const aside = { ...house, parts: house.parts.map((p) => (p.id === beam ? { ...p, aabb: [p.aabb[0], q0, p.aabb[2], q0 + 0.15] as StructurePart['aabb'] } : p)) }
    const short = validateStructure(aside).filter((v) => v.code === STRUCTURAL_VIOLATION.PILLAR_DOES_NOT_REACH_BOND_BEAM).map((v) => v.part)
    const atCorner = onBeam.filter((p) => (p.aabb[0] + p.aabb[2]) / 2 > 11.5).map((p) => p.id)
    expect(atCorner).toHaveLength(1)
    expect(short.sort()).toEqual(onBeam.map((p) => p.id).filter((id) => !atCorner.includes(id)).sort())
  })
})
