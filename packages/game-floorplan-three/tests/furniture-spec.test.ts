import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import { checkSpec } from '@adatechnology/game-contracts'
import { createDestruction } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import { furnitureSpec, tapSpec } from '../src'
import { THREE } from './helpers/houses'
import { fakeDocument } from './helpers/fake-document'
import { interactives } from './helpers/interactives'

const make = (type: string, o: Parameters<typeof furnitureSpec>[2] = {}) => furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, interactives, ...o })

describe('furnitureSpec', () => {
  it('turns the bookcase into boards, uprights and books at the size of the catalogue', () => {
    const f = make('bookcase')
    expect(f.size).toEqual({ w: 1.2, d: 0.35, h: 2 })
    const ids = f.spec.parts.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    const books = f.spec.parts.filter((p) => p.material === 'paper')
    expect(books.length).toBeGreaterThan(20)
    expect(f.spec.parts.filter((p) => p.material === 'mdf').length).toBeGreaterThanOrEqual(5)
    // the uprights touch the floor and stand; the books are loose and rest on a board
    expect(f.spec.parts.filter((p) => p.anchored).length).toBeGreaterThanOrEqual(2)
    expect(books.every((b) => !b.anchored)).toBe(true)
    const resting = f.spec.joints!.filter((j) => j.kind === 'resting')
    expect(resting.length).toBeGreaterThanOrEqual(books.length)
    expect(f.spec.joints!.some((j) => j.kind === 'resting' && books.some((b) => b.id === j.a) && books.some((b) => b.id === j.b))).toBe(false)
    const report = checkSpec(f.spec, { materials: createDestruction({ seed: 1 }).materials.keys() })
    expect(report.problems).toEqual([])
  })

  it('is deterministic per seed and the seed changes the books', () => {
    const a = make('bookcase', { seed: 3 })
    const b = make('bookcase', { seed: 3 })
    const c = make('bookcase', { seed: 4 })
    expect(JSON.stringify(a.spec)).toBe(JSON.stringify(b.spec))
    expect(JSON.stringify(a.spec)).not.toBe(JSON.stringify(c.spec))
  })

  it('draws a table with its top, four legs and no chairs on request, and tells where things rest', () => {
    const withChairs = make('dining_table', { w: 1.6, d: 0.8, h: 0.78 })
    const bare = make('dining_table', { w: 1.6, d: 0.8, h: 0.78, options: { chairs: false } })
    expect(bare.spec.parts.length).toBeLessThan(withChairs.spec.parts.length)
    expect(bare.spec.parts.filter((p) => p.anchored)).toHaveLength(4)
    expect(bare.top).toEqual({ part: expect.any(String), y: expect.closeTo(0.78, 3), parts: expect.any(Array) })
    expect(bare.spec.parts.find((p) => p.id === bare.top!.part)!.material).toBe('wood_hard')
    expect(bare.spec.joints!.filter((j) => j.kind === 'screw').length).toBeGreaterThanOrEqual(4)
  })

  it('a solid top is boards glued edge to edge, and it breaks board by board where it is shot', () => {
    const table = make('gourmet_table_small', { w: 1.6, d: 0.8, h: 0.78, options: { chairs: false } })
    const boards = table.top!.parts!
    expect(boards).toHaveLength(5)
    const parts = boards.map((id) => table.spec.parts.find((p) => p.id === id)!)
    let width = 0
    for (const p of parts) {
      expect(p.material).toBe('wood_hard')
      if (p.shape.kind !== 'box') throw new Error('a board is a box')
      expect(p.shape.size[0]).toBeCloseTo(1.6)
      width += p.shape.size[2]
    }
    expect(width).toBeCloseTo(0.8)
    const near = parts.find((p) => Math.abs(p.position[2] - 0.16) < 0.01)!
    const world = createDestruction({ seed: 1 })
    world.add(table.spec, { id: 'table', position: [0, 0, 0] })
    const fractures: string[] = []
    world.on('fracture', (e) => {
      if (e.type === 'fracture') fractures.push(e.part)
    })
    for (let i = 0; i < 6 && fractures.length === 0; i++) {
      world.shoot([0.4, 1.5, near.position[2]], [0, -1, 0], 2045, 7.62)
      world.update(1 / 60)
    }
    expect(fractures).toEqual([near.id])
    const left = boards.filter((id) => world.part('table', id)!.status !== 'broken')
    expect(left).toHaveLength(4)
  })

  it('a case keeps its boards as they are, and a top too thin for boards is one panel', () => {
    expect(make('bookcase').spec.parts.some((p) => /_b\d+$/.test(p.id))).toBe(false)
    expect(make('dining_table', { w: 1.6, d: 0.3, h: 0.78, options: { chairs: false } }).top?.parts).toBeUndefined()
  })

  it('builds one mesh per part named by the part id', () => {
    const f = make('bookcase')
    const root = f.build(THREE)
    const names = new Set<string>()
    root.traverse((o: { isMesh?: boolean; name: string }) => o.isMesh && names.add(o.name))
    expect([...names].sort()).toEqual(f.spec.parts.map((p) => p.id).sort())
  })

  it('asks for a size when the type is not in the catalogue and refuses an unknown type', () => {
    expect(() => make('no_such_thing')).toThrow(/no builder/)
    expect(() => make('bookcase', { catalog: [] })).toThrow(/catalogue/)
    expect(make('bookcase', { catalog: [], w: 1, d: 0.3, h: 1.5 }).size.h).toBe(1.5)
  })
})

describe('tapSpec', () => {
  it('draws the team\'s counter tap as steel parts and says where the water leaves it', () => {
    const tap = tapSpec(THREE, { document: fakeDocument })
    expect(tap.spec.parts.length).toBeGreaterThanOrEqual(8)
    expect(tap.spec.parts.every((p) => p.material === 'steel')).toBe(true)
    // the lever is drawn too, the water thread is not
    expect(tap.spec.parts.some((p) => p.position[0] > 0.02)).toBe(true)
    expect(tap.spout[1]).toBeGreaterThan(0.04)
    expect(tap.spout[1]).toBeLessThan(0.2)
    expect(tap.spout[2]).toBeGreaterThan(0)
    expect(Math.abs(tap.spout[0])).toBeLessThan(0.01)
    const names = new Set<string>()
    tap.build(THREE).traverse((o: { isMesh?: boolean; name: string }) => o.isMesh && names.add(o.name))
    expect([...names].sort()).toEqual(tap.spec.parts.map((p) => p.id).sort())
  })

  it('draws the wall tap too, and is the same every time', () => {
    const a = tapSpec(THREE, { kind: 'wall', document: fakeDocument })
    const b = tapSpec(THREE, { kind: 'wall', document: fakeDocument })
    expect(a.spec.parts.length).toBeGreaterThan(3)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
})

describe('furnitureSpec of a piece with a tap', () => {
  it('the laundry tub gives its basin, its tap and the spout over the basin', () => {
    const tub = furnitureSpec(THREE, 'laundry_tub', { catalog: defaultFurnitureCatalog(), document: fakeDocument, interactives, options: { materials: { plain: 'ceramic' } } })
    expect(tub.size).toEqual({ w: 0.6, d: 0.55, h: 0.9 })
    expect(tub.spouts).toHaveLength(1)
    const [x, y, z] = tub.spouts[0]!
    // over the basin (inside its footprint), above the rim with room for a bucket under it, below the tap's own height
    expect(Math.abs(x)).toBeLessThan(0.3)
    expect(Math.abs(z)).toBeLessThan(0.275)
    expect(y).toBeGreaterThan(0.9)
    expect(y).toBeLessThan(1.1)
    expect(tub.spec.parts.some((p) => p.material === 'steel')).toBe(true)
    expect(tub.spec.parts.some((p) => p.material === 'ceramic')).toBe(true)
    expect(furnitureSpec(THREE, 'bookcase', { catalog: defaultFurnitureCatalog(), document: fakeDocument, interactives }).spouts).toEqual([])
  })
})

describe('a body painted plain is what the catalogue says it is made of (criterion 1)', () => {
  it.each([
    ['shrub', 'foliage'],
    ['outdoor_pot', 'ceramic'],
    ['mirror', 'glass'],
    ['planter_bed', 'concrete'],
  ])('%s is %s, not moulded plastic', (type, material) => {
    const materials = new Set(make(type).spec.parts.map((part) => part.material))
    expect(materials.has('plastic')).toBe(false)
    expect(materials.has(material)).toBe(true)
  })

  // the fountain is the household object (CLAUDE.md §17): its pump's control box is moulded plastic, the body is concrete
  it('fountain: its body is concrete, only the pump box and the jet are something else', () => {
    const parts = make('fountain').spec.parts
    const volume = (part: (typeof parts)[number]): number => (part.shape.kind === 'box' ? part.shape.size[0] * part.shape.size[1] * part.shape.size[2] : 0)
    const byMaterial = new Map<string, number>()
    for (const part of parts) byMaterial.set(part.material, (byMaterial.get(part.material) ?? 0) + volume(part))
    const concrete = byMaterial.get('concrete') ?? byMaterial.get('stone') ?? 0
    expect(concrete).toBeGreaterThan(0.5 * [...byMaterial.values()].reduce((sum, value) => sum + value, 0))
  })

  // the stand of a water tank stood on four 14 cm pillars of moulded plastic: blown, its slab and pillars flew off as white plastic boards with the tank on them
  it('water tank: the stand it stands on (four pillars and the slab) is concrete, the tank on it moulded polyethylene', () => {
    const parts = make('water_tank').spec.parts
    const height = (part: (typeof parts)[number]): number => part.position[1]
    const stand = parts.filter((part) => part.shape.kind === 'box' && height(part) < 1.1)
    expect(stand.length).toBe(5)
    for (const part of stand) expect(part.material, part.id).toBe('concrete')
    const tank = parts.filter((part) => part.id.startsWith('plain') && part.shape.kind === 'cylinder' && height(part) > 1.1)
    expect(tank.length).toBeGreaterThan(0)
    expect(tank.every((part) => part.material === 'plastic')).toBe(true)
  })

  it('a piece the catalogue says nothing of keeps moulded plastic (a crate whose entry names no material); the catalogue says it for every piece it ships (wood for the crate)', () => {
    const silent = defaultFurnitureCatalog().map((entry) => (entry.type === 'crate' ? { ...entry, material: undefined } : entry))
    expect(make('crate', { catalog: silent }).spec.parts.some((part) => part.material === 'plastic')).toBe(true)
    expect(make('crate').spec.parts.every((part) => part.material !== 'plastic')).toBe(true)
  })
})

describe('an appliance weighs what the catalogue says, and a TV screen is glass (criterion 1)', () => {
  const massOf = (type: string): number => make(type).spec.parts.reduce((sum, part) => sum + (part.mass ?? 0), 0)

  it.each([
    ['washing_machine', 70],
    ['microwave', 14],
    ['tv', 12],
    ['tv_large', 16],
  ])('%s weighs %d kg, shared by its parts', (type, kg) => {
    expect(massOf(type)).toBeCloseTo(kg, 1)
  })

  it('the washing machine and the microwave are steel, not moulded plastic', () => {
    for (const type of ['washing_machine', 'microwave']) {
      const materials = new Set(make(type).spec.parts.map((part) => part.material))
      expect(materials.has('plastic'), type).toBe(false)
      expect(materials.has('steel'), type).toBe(true)
    }
  })

  it('the screen of a TV is glass: a shot shatters it', () => {
    for (const type of ['tv', 'tv_large']) expect(make(type).spec.parts.some((part) => part.material === 'glass'), type).toBe(true)
  })
})

describe('a mirror is a sheet of glass on a thin back, so a shot breaks what holds it (CLAUDE.md §16)', () => {
  const thickness = (part: ReturnType<typeof make>['spec']['parts'][number]): number => (part.shape.kind === 'box' ? Math.min(...part.shape.size) : 0)
  // the wall mirror drawn as a 3 cm slab of aluminium had 1563 hp and kept 120 holes on the wall; the vanity table's was a 1.5 cm steel plate with no glass at all
  // the class (docs/checklist-ajustes.md §8.2): every framed panel, picture or mirror. A picture was a 3 cm box of wood under a cream "glass" (its shards came out
  // white) and the floor mirror a 5 cm slab of hardwood with 4 594 hp that no shot harmed
  it.each(['mirror', 'vanity_table', 'floor_mirror', 'picture_small', 'picture_large'])('%s: its glass is a part of its own and no wide panel of it is thicker than a hardboard back', (type) => {
    const { parts } = make(type).spec
    const mirrorParts = parts.filter((part) => part.shape.kind === 'box' && part.shape.size[0] >= 0.3 && part.shape.size[1] >= 0.3 && thickness(part) < 0.1)
    expect(parts.some((part) => part.material === 'glass'), 'glass').toBe(true)
    for (const panel of mirrorParts) expect(thickness(panel), panel.id).toBeLessThanOrEqual(0.01)
  })

  // the frame and the glass hang from the back through their joints: break the back and they fall, they are not screwed to a wall that may not be there (CLAUDE.md §12)
  it('mirror: only its back is held to the wall; frame and glass hang from it', () => {
    const { parts } = make('mirror').spec
    const held = parts.filter((part) => part.anchored && (part.position?.[1] ?? 0) > 0.3)
    expect(held.map((part) => part.material)).toEqual(['wood_soft'])
    // and once the back is lost nothing of the mirror is left held to the wall: the frame is not screwed to a wall that may not be there
    const world = createDestruction({ seed: 1 })
    const id = world.add(make('mirror').spec, { id: 'mirror' })
    for (let k = 0; k < 60; k++) world.hitPart(id, 'wood_0', { type: 'blunt', point: [0, 1.35, 0], direction: [0, 0, -1], energy: 3000, radius: 0.05, source: 'test' })
    expect(world.state(id)?.parts.find((part) => part.id === 'wood_0')?.status).toBe('broken')
    expect(world.anchoredParts(id)).toEqual([])
  })
})
