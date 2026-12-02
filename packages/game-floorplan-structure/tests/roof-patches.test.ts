import { describe, expect, it } from 'vitest'

import { buildStructure, woodFrameConstruction } from '../src'
import type { Roof, StructuredResult, StructurePart, Support } from '../src'
import { ROOF_PATCH } from '../src/structure/roof'
import { engine } from './support'
import { rectangularHouse } from './synthetic-plan'

const EPS = 0.011

interface Built {
  readonly parts: readonly StructurePart[]
  readonly supports: readonly Support[]
  readonly roof: Roof
}

const generated = (template: string): Built => {
  const result = engine.generate(template, { seed: 1, state: 'normal' }) as StructuredResult & { roof: Roof }
  return { parts: result.structure.parts, supports: result.structure.supports, roof: result.roof }
}

describe('the tiles of a gable roof are laid in patches a blast breaks one by one', () => {
  const cases: Array<[string, () => Built]> = [
    ['townhouse (masonry)', () => generated('townhouse')],
    ['single storey (masonry)', () => generated('single_storey_a')],
    ['wood frame house', () => buildStructure(rectangularHouse({ width: 8, depth: 6, construction: woodFrameConstruction() }))],
  ]
  for (const [name, structureOf] of cases) {
    it(`${name}: no patch of the covering spans more than ${ROOF_PATCH} m up the slope, and each rests on the rafters or trusses at both ends of its bay`, () => {
      const structure = structureOf()
      const panes = structure.parts.filter((p) => p.role === 'roof' && /^roof_[ab]_/.test(p.id))
      expect(panes.length).toBeGreaterThan(20)
      const alongEave = structure.roof.axis === 'u' ? 0 : 1
      for (const pane of panes) {
        const span = [pane.aabb[2] - pane.aabb[0], pane.aabb[3] - pane.aabb[1]]
        expect(span[1 - alongEave], pane.id).toBeLessThanOrEqual(ROOF_PATCH + EPS)
        // (along the eave it spans its bay, from truss to truss: the battens under it carry it to both)
        expect(span[alongEave], pane.id).toBeGreaterThan(ROOF_PATCH)
        const under = structure.supports.filter((s) => s.part === pane.id).map((s) => structure.parts.find((p) => p.id === s.on)!)
        expect(under.length, pane.id).toBeGreaterThanOrEqual(2)
        for (const frame of under) expect(frame.id, pane.id).toMatch(/^(rafter|truss)_/)
      }
    })
  }

  it('the patches cover the pane they were cut from: the same plan area and the same weight', () => {
    const structure = generated('townhouse')
    const panes = structure.parts.filter((p) => p.role === 'roof' && /^roof_a_/.test(p.id))
    const area = panes.reduce((sum, p) => sum + (p.aabb[2] - p.aabb[0]) * (p.aabb[3] - p.aabb[1]), 0)
    const [u0, v0, u1, v1] = structure.roof.aabb!
    // side a is half the roof in plan, eaves included
    expect(area).toBeCloseTo(((u1 - u0) * (v1 - v0)) / 2, 0)
    const mass = panes.reduce((sum, p) => sum + p.mass, 0)
    const perSquareMetre = mass / area
    for (const pane of panes) expect(pane.mass / ((pane.aabb[2] - pane.aabb[0]) * (pane.aabb[3] - pane.aabb[1]))).toBeCloseTo(perSquareMetre, -1)
  })
})
