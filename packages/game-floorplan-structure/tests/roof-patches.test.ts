import { describe, expect, it } from 'vitest'

import { buildStructure, toDestructibleSpec, woodFrameConstruction } from '../src'
import type { Roof, StructuredResult, StructurePart, Support } from '../src'
import { ROOF_PATCH } from '../src/structure/roof'
import { engine, TOWER_TEMPLATES } from './support'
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

const CATALOGUE = (engine.listTemplates().map((entry: { id: string }) => entry.id) as string[]).filter((id) => !TOWER_TEMPLATES.includes(id))
/** A patch cut out of a slope (`roof[_annex]_{a|b}_{bay}_{row}`): its row of tiles, not the whole pane. */
const PATCH = /^roof(_.+)?_[ab]_\d+_\d+$/
/** Colonial clay tiles laid (capa e canal, about 24 a square metre of slope at 2.0 to 2.6 kg each): 40 to 65 kg per m² of slope. */
const COLONIAL_KG_M2: readonly [number, number] = [40, 65]

describe('a roof patch is its own slice of the slope, as heavy as its tiles (every template of the catalogue)', () => {
  const houses = CATALOGUE.flatMap((template) => [1, 2].map((seed) => [template, seed] as const))
  it.each(houses)('%s, seed %i: each patch spans only its row in height, weighs what its tiles weigh and is a thin box laid along the slope', (template, seed) => {
    const result = engine.generate(template, { seed, state: 'normal' }) as StructuredResult & { roof: Roof }
    const patches = result.structure.parts.filter((p) => p.role === 'roof' && PATCH.test(p.id))
    // a flat roof is a slab and a tent its canvas, no patches; a gable roof is laid in them
    if (result.roof.shape !== 'gable') {
      expect(patches).toEqual([])
      return
    }
    expect(patches.length).toBeGreaterThan(0)
    const tan = Math.tan((result.roof.pitch * Math.PI) / 180)
    const cos = Math.cos((result.roof.pitch * Math.PI) / 180)
    const spec = new Map(toDestructibleSpec(result.structure).parts.map((p) => [p.id, p]))
    for (const p of patches) {
      const alongEave = result.roof.axis === 'u' ? 0 : 1
      const run = alongEave === 0 ? p.aabb[3] - p.aabb[1] : p.aabb[2] - p.aabb[0]
      // its row rises run x tan(pitch); the tiles on it add a few centimetres, never the metres from the eave to the ridge
      expect(p.y1 - p.y0, p.id).toBeLessThanOrEqual(run * tan + 0.1)
      const slopeArea = ((p.aabb[2] - p.aabb[0]) * (p.aabb[3] - p.aabb[1])) / cos
      if (result.roof.covering === 'colonial') {
        expect(p.mass / slopeArea, p.id).toBeGreaterThanOrEqual(COLONIAL_KG_M2[0])
        expect(p.mass / slopeArea, p.id).toBeLessThanOrEqual(COLONIAL_KG_M2[1])
      }
      // in the destruction world it is a slab of tiles tilted with the slope: thin, and not a box standing on the eave
      const part = spec.get(p.id)!
      expect(part.shape.kind, p.id).toBe('box')
      if (part.shape.kind !== 'box') continue
      expect(Math.min(...part.shape.size), p.id).toBeLessThanOrEqual(0.1)
      const tilt = Math.hypot(part.rotation?.[0] ?? 0, part.rotation?.[2] ?? 0)
      expect(tilt, p.id).toBeCloseTo((result.roof.pitch * Math.PI) / 180, 2)
    }
  })
})

/** A rafter of a gable roof (`rafter[_annex]_{a|b}_{k}`): one timber from the eave to the ridge. */
const RAFTER = /^rafter(_.+)?_[ab]_\d+$/

describe('a rafter is the timber it is, tilted with the slope (every template of the catalogue)', () => {
  const houses = CATALOGUE.flatMap((template) => [1, 2].map((seed) => [template, seed] as const))
  it.each(houses)('%s, seed %i: in the destruction world each rafter is a beam laid along its slope, not a box standing on the eave round the air under it', (template, seed) => {
    const result = engine.generate(template, { seed, state: 'normal' }) as StructuredResult & { roof: Roof }
    const rafters = result.structure.parts.filter((p) => RAFTER.test(p.id))
    if (result.roof.shape !== 'gable') {
      expect(rafters).toEqual([])
      return
    }
    const pitch = (result.roof.pitch * Math.PI) / 180
    const spec = new Map(toDestructibleSpec(result.structure).parts.map((p) => [p.id, p]))
    for (const r of rafters) {
      const part = spec.get(r.id)!
      expect(part.shape.kind, r.id).toBe('box')
      if (part.shape.kind !== 'box') continue
      const [width, depth, length] = [...part.shape.size].sort((a, b) => a - b)
      // its section is a timber's (8 x 12 cm), not the rise of the roof; its length is its run measured along the slope
      expect(depth, r.id).toBeLessThanOrEqual(0.2)
      const run = Math.max(r.aabb[2] - r.aabb[0], r.aabb[3] - r.aabb[1])
      expect(length, r.id).toBeCloseTo(run / Math.cos(pitch), 1)
      const tilt = Math.hypot(part.rotation?.[0] ?? 0, part.rotation?.[2] ?? 0)
      expect(tilt, r.id).toBeCloseTo(pitch, 2)
      // and it weighs that timber, no more (the rafter's density is its material's, the ridge's)
      const ridge = result.structure.parts.find((p) => p.id.startsWith('ridge') && p.material === r.material)
      if (!ridge) continue
      const density = ridge.mass / ((ridge.aabb[2] - ridge.aabb[0]) * (ridge.aabb[3] - ridge.aabb[1]) * (ridge.y1 - ridge.y0))
      expect(r.mass / (width * depth * length), r.id).toBeGreaterThan(density * 0.8)
      expect(r.mass / (width * depth * length), r.id).toBeLessThan(density * 1.25)
    }
  })
})
