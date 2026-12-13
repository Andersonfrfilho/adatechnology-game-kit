import { describe, expect, it } from 'vitest'

import { buildStructure, logCabinConstruction, toDestructibleSpec, woodFrameConstruction } from '../src'
import type { Construction } from '../src'
import { engine } from './support'
import { rectangularHouse } from './synthetic-plan'
import { breakParts, idsStarting, pillarsOfOneWall } from './world-helpers'
import type { StructuredResult } from '../src'

const specOf = (construction: Construction | undefined, porch = 0, wallDetail: 'coarse' | 'panels' = 'panels') =>
  toDestructibleSpec(buildStructure(rectangularHouse({ width: 8, depth: 6, porch, ...(construction ? { construction } : {}) }), { wallDetail }), { wallDetail })

describe('porch: its own posts carry its roof, and only its roof', () => {
  for (const [name, construction] of [['masonry (concrete posts)', undefined], ['wood frame house (wood posts)', woodFrameConstruction()], ['log cabin (wood posts)', logCabinConstruction()]] as const) {
    it(`${name}: taking the posts away drops the porch roof and nothing else`, () => {
      const spec = specOf(construction, 1.8)
      const posts = idsStarting(spec, 'porch_post_')
      expect(posts.length).toBeGreaterThanOrEqual(2)
      const fallen = breakParts(spec, posts)
      expect(fallen.stands('porch_roof_porch')).toBe(false)
      const house = spec.parts.map((p) => p.id).filter((id) => !id.startsWith('porch_') && id !== 'ground' && !id.startsWith('steps_'))
      expect(house.filter((id) => !fallen.stands(id))).toEqual([])
    })
  }

  it('the posts are concrete in masonry and wood in the timber houses', () => {
    const materialsOf = (construction?: Construction) => [...new Set(buildStructure(rectangularHouse({ porch: 1.8, ...(construction ? { construction } : {}) })).parts.filter((p) => p.id.startsWith('porch_post_')).map((p) => p.material))]
    expect(materialsOf()).toEqual(['concrete'])
    expect(materialsOf(woodFrameConstruction())).toEqual(['wood_soft'])
    expect(materialsOf(logCabinConstruction())).toEqual(['wood_hard'])
  })

  it('one post of three is lost and the roof stays on the other two', () => {
    const spec = specOf(woodFrameConstruction(), 1.8)
    const fallen = breakParts(spec, idsStarting(spec, 'porch_post_').slice(0, 1))
    expect(fallen.stands('porch_roof_porch')).toBe(true)
  })

  it('every post stands on a footing and the porch roof rests on the posts', () => {
    const structure = buildStructure(rectangularHouse({ porch: 1.8 }))
    const postIds = structure.parts.filter((p) => p.id.startsWith('porch_post_')).map((p) => p.id)
    const roofSupports = structure.supports.filter((s) => s.part === 'porch_roof_porch' && s.bears !== false).map((s) => s.on)
    expect(roofSupports.sort()).toEqual(postIds.sort())
    expect(structure.supports.filter((s) => s.part === 'porch_floor_porch').every((s) => s.on.startsWith('porch_footing_') || s.on === 'foundation_raft')).toBe(true)
  })

  it('in the coarse detail the porch roof also rests on the house wall: it shares its load with it, and without its posts it comes down off the ledger', () => {
    const structure = buildStructure(rectangularHouse({ width: 8, depth: 6, porch: 1.8 }), { wallDetail: 'coarse' })
    const spec = toDestructibleSpec(structure, { wallDetail: 'coarse' })
    expect(spec.joints!.some((j) => j.a === 'porch_roof_porch' && j.b.startsWith('wall_'))).toBe(true)
    const fallen = breakParts(spec, idsStarting(spec, 'porch_post_'))
    expect(fallen.stands('porch_roof_porch')).toBe(false)
    // the Visor de casas 3D sized and held it by the support nearest the ground: there it stays on the wall
    const visor = breakParts(toDestructibleSpec(structure, { wallDetail: 'coarse', loadSharing: 'nearest' }), idsStarting(spec, 'porch_post_'))
    expect(visor.stands('porch_roof_porch')).toBe(true)
  })
})

describe('reinforced concrete frame: pillars, bond beams and slabs', () => {
  const frameOf = (template: string, seed = 3) => {
    const result = engine.generate(template, { seed, state: 'normal' }) as StructuredResult
    return { result, spec: toDestructibleSpec(result.structure, { portico: true }) }
  }

  it('flat-roof house: one corner pillar lost and the slab stays; the four corners and the wall pillars carry it; every pillar and the slab is down', () => {
    const { spec } = frameOf('budget_slab_house')
    const pillars = idsStarting(spec, 'column_0_')
    const panels = idsStarting(spec, 'slab_top_p')
    expect(pillars).toHaveLength(4)
    expect(panels.length).toBeGreaterThan(1)
    const one = breakParts(spec, pillars.slice(0, 1))
    expect(panels.every((id) => one.stands(id))).toBe(true)
    // the pillars along the walls carry the slab too: the four corners alone do not bring it down, every pillar of the storey does
    expect(panels.every((id) => breakParts(spec, pillars).stands(id))).toBe(true)
    const all = breakParts(spec, pillars.concat(idsStarting(spec, 'wall_column_0_')))
    expect(panels.some((id) => !all.stands(id))).toBe(true)
  })

  it('two storeys: one pillar lost and the slab above and the roof stay; the pillars of one wall and part of the slab above falls; every pillar and the roof falls too', () => {
    const { spec } = frameOf('townhouse')
    const pillars = idsStarting(spec, 'column_0_')
    const panels = idsStarting(spec, 'slab_1_p')
    const one = breakParts(spec, pillars.slice(0, 1))
    expect(panels.every((id) => one.stands(id))).toBe(true)
    expect(idsStarting(spec, 'roof_').every((id) => one.stands(id))).toBe(true)
    const two = breakParts(spec, pillarsOfOneWall(spec, pillars, idsStarting(spec, 'wall_column_0_')))
    expect(panels.some((id) => !two.stands(id))).toBe(true)
    const all = breakParts(spec, pillars.concat(idsStarting(spec, 'wall_column_0_')))
    expect(idsStarting(spec, 'roof_').every((id) => all.stands(id))).toBe(false)
  })

  it('a commercial building is a frame by default: the pillars carry it', () => {
    const result = engine.generate('market', { seed: 2, state: 'normal' }) as StructuredResult
    expect(result.structure.framed).toBe(true)
    const spec = toDestructibleSpec(result.structure)
    const pillars = idsStarting(spec, 'column_0_')
    expect(pillars.length).toBeGreaterThan(2)
    const oneDown = breakParts(spec, pillars.slice(0, 1))
    expect(idsStarting(spec, 'roof_a_').every((id) => oneDown.stands(id))).toBe(true)
    const allDown = breakParts(spec, pillars.concat(idsStarting(spec, 'wall_column_0_')))
    expect(idsStarting(spec, 'roof_a_').every((id) => allDown.stands(id))).toBe(false)
  })

  it('the rebar of the concrete parts is declared by the construction (steel)', () => {
    const result = engine.generate('townhouse', { seed: 1, state: 'normal' }) as StructuredResult
    expect(result.construction.frame.rebar).toBe('steel')
    expect(result.structure.parts.filter((p) => p.material === 'concrete').length).toBeGreaterThan(0)
  })
})

describe('wood frame house: the roof section falls with the wall it rests on', () => {
  it('cutting the studs of one long wall drops the roof side above it and leaves the other side', () => {
    const spec = specOf(woodFrameConstruction())
    const fallen = breakParts(spec, ['wall_0_0'])
    expect(fallen.stands('wall_0_0')).toBe(false)
    expect(fallen.stands('plate_0_0')).toBe(false)
    const sideA = idsStarting(spec, 'roof_a_')
    // only the end bays stay, held by the corner rafter on the gable wall (a bay is laid in patches, `roof_a_<bay>_<patch>`)
    const bayOf = (id: string): string => id.split('_').slice(0, 3).join('_')
    expect(new Set(sideA.filter((id) => fallen.stands(id)).map(bayOf)).size).toBeLessThanOrEqual(2)
    expect(new Set(sideA.filter((id) => !fallen.stands(id)).map(bayOf)).size).toBeGreaterThan(2)
    expect(idsStarting(spec, 'roof_b_').every((id) => fallen.stands(id))).toBe(true)
    expect(fallen.stands('wall_0_1')).toBe(true)
  })

  it('a rafter needs its foot on the eave wall line and its head on the ridge; an inner bearing wall under it (log cabin) does not keep it up when the plate goes', () => {
    // an 8 x 6 m log cabin (its inner walls bear) with an inner wall under side a, halfway between the eave wall and the ridge
    const source = rectangularHouse({ width: 8, depth: 6, construction: logCabinConstruction() })
    source.walls.push({ ...source.walls[0]!, v0: 1.5, v1: 1.5, exterior: false, sides: ['living', 'living'] })
    const spec = toDestructibleSpec(buildStructure(source), { wallDetail: 'coarse' })
    const joints = spec.joints ?? []
    const keyed = (rafter: string, key: string) => joints.filter((j) => j.a === rafter && j.required === key).map((j) => j.b)
    const rafters = idsStarting(spec, 'rafter_a_')
    expect(rafters.every((id) => keyed(id, 'head').length === 1)).toBe(true)
    // the rafters that rest on an inner wall too: that wall is an extra support, never their foot
    const onInnerWall = rafters.filter((id) => joints.some((j) => j.a === id && j.required === undefined && j.b.startsWith('wall_')))
    expect(onInnerWall.length).toBeGreaterThan(0)
    const feet = [...new Set(onInnerWall.flatMap((id) => keyed(id, 'foot')))]
    expect(feet.length).toBeGreaterThan(0)
    const fallen = breakParts(spec, feet)
    expect(onInnerWall.filter((id) => fallen.stands(id))).toEqual([])
  })

  it('the load path is declared: roof panes on rafters, rafters on the plates, plates on the walls, walls on the foundation', () => {
    const structure = buildStructure(rectangularHouse({ width: 8, depth: 6, construction: woodFrameConstruction() }))
    const supportsOf = (id: string) => structure.supports.filter((s) => s.part === id).map((s) => s.on)
    expect(supportsOf('roof_a_0_0')).not.toEqual([])
    expect(supportsOf('roof_a_0_0').every((id) => id.startsWith('rafter_a_'))).toBe(true)
    expect(supportsOf('rafter_a_3')).toContain('plate_0_0')
    expect(supportsOf('plate_0_0')).toEqual(['wall_0_0'])
    expect(supportsOf('wall_0_0')).toEqual(['foundation_raft'])
    expect(supportsOf('foundation_raft')).toEqual(['ground'])
    expect(structure.parts.find((p) => p.id === 'ridge')).toBeDefined()
  })

  it('the studs are declared on the wall and a bearing wall weighs 35% of solid wood', () => {
    const structure = buildStructure(rectangularHouse({ construction: woodFrameConstruction() }))
    const wall = structure.parts.find((p) => p.id === 'wall_0_0')!
    expect(wall.studs).toEqual({ spacing: 0.4, section: '38x89' })
    const volume = (wall.aabb[2] - wall.aabb[0]) * (wall.aabb[3] - wall.aabb[1]) * (wall.y1 - wall.y0)
    expect(wall.mass).toBeCloseTo(volume * 500 * 0.35, -1)
  })
})

describe('shack: timber posts carry the roof, the sheet walls only close', () => {
  it('a sheet wall can go and nothing falls', async () => {
    const { shackConstruction } = await import('../src')
    const spec = specOf(shackConstruction())
    const fallen = breakParts(spec, ['wall_0_0'])
    expect(fallen.down).toEqual(new Set(['wall_0_0']))
  })
})
