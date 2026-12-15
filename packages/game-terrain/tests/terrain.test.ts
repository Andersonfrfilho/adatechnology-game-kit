import { describe, expect, it } from 'vitest'
import { createTerrain } from '../src'

const BOUNDS = [-10, -10, 10, 10] as const
const make = (surface: string, budget = {}) => createTerrain({ bounds: BOUNDS, layout: { surface }, budget })
const GRENADE = 800_000
const PISTOL = 500

const settle = (terrain: ReturnType<typeof make>, seconds = 6): void => {
  for (let t = 0; t < seconds; t += 1 / 60) terrain.update(1 / 60)
}

describe('digging by strata', () => {
  it('a grenade digs a real crater in soil and only spalls a slab', () => {
    const soil = make('dirt')
    const slab = make('concrete_slab')
    const a = soil.strike('explosive', { x: 0, z: 0, energy: GRENADE })
    const b = slab.strike('explosive', { x: 0, z: 0, energy: GRENADE })
    expect(a.depth).toBeGreaterThan(0.2)
    expect(a.radius).toBeGreaterThan(0.45)
    expect(b.depth).toBeLessThan(0.03)
    expect(soil.heightAt(0, 0)).toBeLessThan(slab.heightAt(0, 0))
  })

  it('never goes through a slab, however many blows', () => {
    const slab = make('concrete_slab')
    for (let i = 0; i < 400; i++) slab.strike('explosive', { x: 0, z: 0, energy: GRENADE * 4 })
    expect(slab.heightAt(0, 0)).toBeGreaterThanOrEqual(-0.12 - 1e-4)
    const column = slab.columnAt(0, 0)
    expect(column.remaining).toBeLessThan(1e-3)
    expect(slab.strike('explosive', { x: 0, z: 0, energy: GRENADE }).atLimit).toBe(true)
  })

  it('exposes the rebar past the cover and the bars slow the digging', () => {
    const slab = make('concrete_slab')
    let first = 0
    let result = slab.strike('explosive', { x: 0, z: 0, energy: GRENADE * 6 })
    first = result.depth
    expect(result.rebarExposed).toBe(first >= 0.03)
    while (!result.rebarExposed) result = slab.strike('explosive', { x: 0, z: 0, energy: GRENADE * 6 })
    const past = slab.strike('explosive', { x: 0, z: 0, energy: GRENADE * 6 })
    expect(past.depth).toBeLessThan(0.03)
    expect(past.exposed).toBe('concrete')
  })

  it('lawn: turf first, soil next, and rock is the end', () => {
    const lawn = make('lawn')
    const first = lawn.strike('explosive', { x: 0, z: 0, energy: GRENADE })
    expect(first.removed.map((entry) => entry.material)).toEqual(['turf', 'soil'])
    expect(first.exposed).toBe('soil')
    for (let i = 0; i < 60; i++) lawn.strike('explosive', { x: 0, z: 0, energy: GRENADE * 3 })
    expect(lawn.columnAt(0, 0).material).toBe('stone')
    expect(lawn.heightAt(0, 0)).toBeGreaterThanOrEqual(-2.05 - 1e-4)
  })

  it('tile comes off exposing the mortar, then the slab; asphalt exposes the gravel', () => {
    const tile = make('tile_floor')
    const shot = tile.strike('ballistic', { x: 1, z: 1, energy: 3400 })
    expect(shot.radius).toBeGreaterThanOrEqual(0.05)
    expect(shot.removed[0]!.material).toBe('ceramic')
    expect(shot.exposed).toBe('mortar')
    const road = make('road')
    const blast = road.strike('explosive', { x: 0, z: 0, energy: GRENADE * 12 })
    expect(blast.removed.map((entry) => entry.material)).toContain('gravel')
  })

  it('a punch does nothing to concrete but dents soil', () => {
    expect(make('concrete_slab').strike('blunt', { x: 0, z: 0, energy: 100 }).radius).toBe(0)
    expect(make('dirt').strike('blunt', { x: 0, z: 0, energy: 100 }).radius).toBeGreaterThan(0)
  })

  it('a bigger round makes a bigger mark at the exact point', () => {
    const results = [PISTOL, 1700, 3400, 18000].map((energy) => make('concrete_slab').strike('ballistic', { x: 2, z: -3, energy }))
    for (let i = 1; i < results.length; i++) expect(results[i]!.radius).toBeGreaterThan(results[i - 1]!.radius)
    const terrain = make('concrete_slab')
    terrain.strike('ballistic', { x: 2, z: -3, energy: PISTOL })
    expect(terrain.marks()[0]).toMatchObject({ x: 2, z: -3 })
  })
})

describe('repeated blows', () => {
  it('the same point goes deeper, one stage at a time, up to the limit', () => {
    const terrain = make('dirt')
    const depths: number[] = []
    for (let i = 0; i < 80; i++) {
      terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE })
      depths.push(terrain.columnAt(0, 0).depth)
    }
    expect(depths[1]!).toBeGreaterThan(depths[0]!)
    expect(depths[10]!).toBeGreaterThan(depths[1]!)
    expect(Math.max(...depths)).toBeLessThanOrEqual(2.3 + 1e-4)
  })

  it('pocks merge into one mark that grows and is dug into the height field', () => {
    const terrain = make('concrete_slab')
    for (let i = 0; i < 3; i++) terrain.strike('ballistic', { x: 0, z: 0, energy: PISTOL })
    expect(terrain.marks()).toHaveLength(1)
    expect(terrain.marks()[0]!.count).toBe(3)
    for (let i = 0; i < 300; i++) terrain.strike('ballistic', { x: 0, z: 0, energy: PISTOL })
    expect(terrain.heightAt(0, 0)).toBeLessThan(0)
    expect(terrain.heightAt(0, 0)).toBeGreaterThanOrEqual(-0.12 - 1e-4)
  })
})

describe('bars under load', () => {
  const digDown = (terrain: ReturnType<typeof make>): void => {
    terrain.dug.fill(0.12)
  }
  const bendAtCentre = (terrain: ReturnType<typeof make>): number => terrain.barBend[Math.round(terrain.rows / 2) * terrain.stride + Math.round(terrain.columns / 2)]!

  it('covered bars take nothing; bare bars bend with each blow', () => {
    const terrain = make('concrete_slab')
    terrain.strike('explosive', { x: 0, z: 0, energy: 1000 })
    expect(bendAtCentre(terrain)).toBe(0)
    digDown(terrain)
    const before = bendAtCentre(terrain)
    terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE / 8 })
    expect(bendAtCentre(terrain)).toBeGreaterThan(before)
  })

  it('a slab on the ground keeps the floor when its bars give way', () => {
    const terrain = make('concrete_slab')
    digDown(terrain)
    let collapsed = false
    for (let i = 0; i < 40; i++) collapsed = terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE }).collapsed || collapsed
    expect(bendAtCentre(terrain)).toBeGreaterThan(1)
    expect(collapsed).toBe(false)
    expect(terrain.heightAt(0, 0)).toBeGreaterThanOrEqual(-0.12 - 1e-4)
  })

  it('a slab with nothing under it opens onto the floor below, only where the bars gave way', () => {
    const terrain = make('suspended_slab')
    digDown(terrain)
    let result = terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE / 8 })
    expect(result.collapsed).toBe(false)
    expect(terrain.heightAt(0, 0)).toBeGreaterThan(-0.2)
    for (let i = 0; i < 40 && !result.collapsed; i++) result = terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE })
    expect(result.collapsed).toBe(true)
    expect(terrain.heightAt(0, 0)).toBeLessThan(-3)
    expect(terrain.heightAt(5, 5)).toBeCloseTo(-0.12, 5)
  })

  it('a weight standing on bare bars bends them, and they do not spring back when it leaves', () => {
    const terrain = make('concrete_slab')
    terrain.bear([{ x: 0, z: 0, radius: 0.2, newtons: 800 }])
    expect(bendAtCentre(terrain)).toBe(0)
    digDown(terrain)
    terrain.bear([{ x: 0, z: 0, radius: 0.2, newtons: 800 }])
    const person = bendAtCentre(terrain)
    expect(person).toBeGreaterThan(0.1)
    expect(person).toBeLessThan(0.5)
    terrain.bear([])
    expect(bendAtCentre(terrain)).toBe(person)
    terrain.bear([{ x: 0, z: 0, radius: 0.2, newtons: 1600 }])
    expect(bendAtCentre(terrain)).toBeCloseTo(person * 2, 5)
  })

  it('a weight standing still on bare bars marks no chunk to be drawn again each time it is weighed', () => {
    // the bend is kept in 32 bits: for some weights the kept value rounds under the 64-bit one, so the same weight weighed again still reads as more bend; those must not mark
    // the ground again. Twenty weights, a person's to a heavy load, cover both roundings
    for (let k = 0; k < 20; k++) {
      const terrain = make('concrete_slab')
      digDown(terrain)
      const weight = { x: 0, z: 0, radius: 0.2, newtons: 700 + 37 * k }
      terrain.bear([weight])
      expect(bendAtCentre(terrain)).toBeGreaterThan(0)
      while (terrain.dirtyChunkCount > 0) terrain.drainDirtyChunks(1_000)
      terrain.bear([weight])
      terrain.bear([weight])
      expect(terrain.dirtyChunkCount, `${weight.newtons} N`).toBe(0)
    }
  })

  it('weights over the same bars add up: a stack of blocks is as heavy as their sum', () => {
    const one = make('suspended_slab')
    digDown(one)
    const block = { x: 0, z: 0, radius: 0.16, newtons: 590 }
    expect(one.bear([block])).toBe(false)
    const stack = make('suspended_slab')
    digDown(stack)
    expect(stack.bear(Array.from({ length: 9 }, () => block))).toBe(true)
    expect(stack.heightAt(0, 0)).toBeLessThan(-3)
    const sideBySide = make('suspended_slab')
    digDown(sideBySide)
    const grid = Array.from({ length: 9 }, (_, i) => ({ ...block, x: ((i % 3) - 1) * 0.33, z: (Math.floor(i / 3) - 1) * 0.33 }))
    expect(sideBySide.bear(grid)).toBe(true)
  })

  it('a slab over a void gives way under a weight its bare bars cannot hold; on the ground it only sags', () => {
    const void_ = make('suspended_slab')
    digDown(void_)
    expect(void_.bear([{ x: 0, z: 0, radius: 0.3, newtons: 1000 }])).toBe(false)
    expect(void_.heightAt(0, 0)).toBeGreaterThan(-0.2)
    expect(void_.bear([{ x: 0, z: 0, radius: 0.3, newtons: 9000 }])).toBe(true)
    expect(void_.heightAt(0, 0)).toBeLessThan(-3)
    expect(void_.heightAt(5, 5)).toBeCloseTo(-0.12, 5)
    const ground = make('concrete_slab')
    digDown(ground)
    expect(ground.bear([{ x: 0, z: 0, radius: 0.3, newtons: 9000 }])).toBe(false)
    expect(ground.heightAt(0, 0)).toBeCloseTo(-0.12, 5)
  })

  it('weight on the intact part of a slab is the concrete\'s', () => {
    const terrain = make('suspended_slab')
    terrain.bear([{ x: 0, z: 0, radius: 0.3, newtons: 20000 }])
    expect(bendAtCentre(terrain)).toBe(0)
    expect(terrain.heightAt(0, 0)).toBe(0)
  })

  it('the snapshot keeps the bent bars', () => {
    const terrain = make('concrete_slab')
    digDown(terrain)
    terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE / 8 })
    const bend = bendAtCentre(terrain)
    const saved = JSON.parse(JSON.stringify(terrain.serialize()))
    terrain.reset()
    terrain.load(saved)
    expect(bendAtCentre(terrain)).toBeCloseTo(bend, 5)
  })
})

describe('budget', () => {
  it('keeps the marks of an area under its limit by merging', () => {
    const terrain = make('concrete_slab', { maxMarksPerArea: 8 })
    for (let i = 0; i < 60; i++) terrain.strike('ballistic', { x: 0.1 + (i % 10) * 0.17, z: 0.1 + Math.floor(i / 10) * 0.28, energy: PISTOL })
    expect(terrain.marks().length).toBeLessThanOrEqual(8)
    expect(terrain.marks().reduce((sum, mark) => sum + mark.count, 0)).toBeGreaterThan(8)
  })

  it('past the global limit the oldest mark goes', () => {
    const terrain = make('concrete_slab', { maxMarks: 10 })
    for (let i = 0; i < 40; i++) terrain.strike('ballistic', { x: -9 + i * 0.45, z: 0, energy: PISTOL })
    expect(terrain.marks().length).toBeLessThanOrEqual(10)
    expect(Math.min(...terrain.marks().map((mark) => mark.x))).toBeGreaterThan(-9)
  })

  it('redraws only the budget of chunks per frame', () => {
    const terrain = make('dirt', { maxDirtyChunksPerFrame: 2 })
    terrain.drainDirtyChunks(1e6)
    terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE * 40 })
    expect(terrain.drainDirtyChunks().length).toBe(2)
    expect(terrain.stats().dirtyChunks).toBeGreaterThan(0)
  })

  it('thrown pieces stay under the limit', () => {
    const terrain = make('concrete_slab', { maxDebris: 30 })
    for (let i = 0; i < 30; i++) terrain.strike('explosive', { x: i * 0.5 - 7, z: 0, energy: GRENADE })
    expect(terrain.debris().length).toBeLessThanOrEqual(30)
  })
})

describe('what is thrown and the rim', () => {
  it('soil heaps a rim and the clods land and join the ground; nothing is created', () => {
    const terrain = make('dirt')
    const result = terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE })
    expect(terrain.heightAt(result.radius * 1.2, 0)).toBeGreaterThan(0)
    expect(terrain.debris().length).toBeGreaterThan(4)
    settle(terrain)
    expect(terrain.stats().debrisMoving).toBe(0)
    expect(terrain.debris().filter((piece) => piece.material === 'soil')).toHaveLength(0)
    let added = 0
    terrain.loose.forEach((value) => {
      added += value
    })
    let taken = 0
    terrain.dug.forEach((value) => {
      taken += value
    })
    expect(added).toBeGreaterThan(0)
    expect(added).toBeLessThanOrEqual(taken * 1.05)
  })

  it('concrete has no rim: its chips stay as rubble on the ground', () => {
    const terrain = make('concrete_slab')
    terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE })
    settle(terrain)
    const pieces = terrain.debris()
    expect(pieces.length).toBeGreaterThan(0)
    expect(pieces.every((piece) => piece.atRest)).toBe(true)
    let heaped = 0
    terrain.loose.forEach((value) => {
      heaped += value
    })
    expect(heaped).toBe(0)
    for (const piece of pieces) expect(piece.position[1]).toBeGreaterThanOrEqual(terrain.heightAt(piece.position[0], piece.position[2]) - 1e-3)
  })

  it('a sand crater slides back to the slope sand holds', () => {
    const terrain = make('sand')
    terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE })
    settle(terrain, 8)
    const limit = Math.tan((34 * Math.PI) / 180)
    let steepest = 0
    for (let x = -1.5; x <= 1.5; x += 0.1) steepest = Math.max(steepest, Math.abs(terrain.heightAt(x + 0.1, 0) - terrain.heightAt(x, 0)) / 0.1)
    expect(steepest).toBeLessThan(limit + 0.25)
  })
})

describe('support', () => {
  it('a piece at rest falls when the ground under it is dug, and stays on the new floor', () => {
    const rock = createTerrain({ bounds: BOUNDS, layout: { surface: 'stone_paving' } })
    rock.strike('explosive', { x: 0, z: 0, energy: GRENADE })
    settle(rock as ReturnType<typeof make>)
    const piece = rock.debris().find((candidate) => candidate.atRest && rock.contains(candidate.position[0] + 2, candidate.position[2] + 2) && rock.contains(candidate.position[0] - 2, candidate.position[2] - 2))!
    const before = piece.position[1]
    rock.strike('explosive', { x: piece.position[0], z: piece.position[2], energy: GRENADE * 40 })
    settle(rock as ReturnType<typeof make>)
    expect(piece.position[1]).toBeLessThan(before)
    expect(piece.position[1]).toBeLessThan(rock.heightAt(piece.position[0], piece.position[2]) + 0.05)
  })

  it('tells where the ground changed, for what rests on it', () => {
    const terrain = make('dirt')
    const regions: { x: number; z: number; radius: number }[] = []
    const stop = terrain.onDeform((region) => regions.push(region))
    terrain.strike('explosive', { x: 3, z: -2, energy: GRENADE })
    expect(regions[0]).toMatchObject({ x: 3, z: -2 })
    expect(regions[0]!.radius).toBeGreaterThan(0.5)
    stop()
    regions.length = 0
    terrain.strike('explosive', { x: 3, z: -2, energy: GRENADE })
    expect(regions).toHaveLength(0)
  })

  it('rubble that settles raises the ground and tells the region it raised, batched per update', () => {
    // no sliding: every rise after the blow is rubble that settled
    const terrain = make('dirt', { maxSlideCellsPerFrame: 0 })
    terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE * 4 })
    const probes: [number, number][] = []
    // one probe on each vertex of the 0.1 m grid
    for (let column = 0; column <= 200; column++) for (let row = 0; row <= 200; row++) probes.push([-10 + column * 0.1, -10 + row * 0.1])
    const before = probes.map(([x, z]) => terrain.heightAt(x, z))
    const regions: { x: number; z: number; radius: number }[] = []
    terrain.onDeform((region) => regions.push(region))
    let updates = 0
    for (let t = 0; t < 8; t += 1 / 60) {
      terrain.update(1 / 60)
      updates++
    }
    const raised = probes.filter(([x, z], i) => terrain.heightAt(x, z) > before[i]! + 1e-4)
    expect(raised.length).toBeGreaterThan(0)
    for (const [x, z] of raised) expect(regions.some((region) => Math.hypot(region.x - x, region.z - z) <= region.radius)).toBe(true)
    // at most one per update, never one per vertex
    expect(regions.length).toBeLessThanOrEqual(updates)
  })

  it('filling a hole from a heap far away tells where the earth was taken from too', () => {
    const terrain = make('dirt')
    terrain.dig({ x: 0, z: 0, size: [0.5, 0.5], depth: 0.2, dump: { x: 6, z: 6 } })
    const regions: { x: number; z: number; radius: number }[] = []
    terrain.onDeform((region) => regions.push(region))
    expect(terrain.fill({ x: 0, z: 0, size: [0.5, 0.5], volume: 0.02, from: { x: 6, z: 6, radius: 1.5 } })).toBeGreaterThan(0)
    expect(regions.some((region) => Math.hypot(region.x - 6, region.z - 6) <= region.radius)).toBe(true)
    expect(regions.some((region) => Math.hypot(region.x, region.z) <= region.radius)).toBe(true)
  })

  it('a reset and a load tell that the whole ground changed', () => {
    const terrain = make('dirt')
    const regions: { x: number; z: number; radius: number }[] = []
    terrain.onDeform((region) => regions.push(region))
    terrain.reset()
    terrain.load(terrain.serialize())
    expect(regions.length).toBeGreaterThanOrEqual(2)
    expect(regions.every((region) => region.radius >= Math.hypot(20, 20) / 2 - 1e-6)).toBe(true)
  })

  it('a slab that opens says so too', () => {
    const terrain = make('suspended_slab')
    terrain.dug.fill(0.12)
    let regions = 0
    terrain.onDeform(() => regions++)
    for (let i = 0; i < 12; i++) terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE })
    expect(terrain.heightAt(0, 0)).toBeLessThan(-3)
    expect(regions).toBeGreaterThan(0)
  })

  it('beyond the terrain the ground is flat, whatever happened at its edge', () => {
    const terrain = make('dirt')
    terrain.strike('explosive', { x: 9.9, z: 0, energy: GRENADE * 4 })
    expect(terrain.heightAt(9.9, 0)).toBeLessThan(0)
    expect(terrain.heightAt(10.5, 0)).toBe(0)
  })
})

describe('fire', () => {
  it('chars turf and wood and only soots concrete', () => {
    for (const [surface, least, most] of [['lawn', 0.9, 1], ['wood_floor', 0.9, 1], ['concrete_slab', 0.3, 0.45]] as const) {
      const terrain = make(surface)
      terrain.burn({ x: 0, z: 0, radius: 0.5, temperature: 900, seconds: 8 })
      const column = terrain.columnAt(0, 0)
      expect(column.scorch).toBeGreaterThanOrEqual(least)
      expect(column.scorch).toBeLessThanOrEqual(most)
    }
  })

  it('wood burns away, concrete does not', () => {
    const wood = make('wood_floor')
    wood.burn({ x: 0, z: 0, radius: 0.5, temperature: 900, seconds: 8 })
    expect(wood.heightAt(0, 0)).toBeLessThan(0)
    const slab = make('concrete_slab')
    slab.burn({ x: 0, z: 0, radius: 0.5, temperature: 900, seconds: 8 })
    expect(slab.heightAt(0, 0)).toBe(0)
  })

  it('a flame held on the ground draws it again only when its burn moves a visible step, not every frame', () => {
    for (const surface of ['concrete_slab', 'wood_floor'] as const) {
      const terrain = make(surface)
      terrain.drainDirtyChunks(Infinity)
      let redrawnFrames = 0
      for (let frame = 0; frame < 120; frame++) {
        terrain.applyHit({ type: 'fire', point: [0, 0.1, 0], radius: 0.5, temperature: 900, duration: 1 / 60 })
        if (terrain.drainDirtyChunks(Infinity).length > 0) redrawnFrames++
      }
      const scorch = terrain.columnAt(0, 0).scorch
      // the burn itself is the same as ever; only the redraws follow the 64 steps of scorch it went through
      expect(scorch).toBeGreaterThan(0.05)
      expect(redrawnFrames, surface).toBeGreaterThan(0)
      expect(redrawnFrames, surface).toBeLessThanOrEqual(Math.ceil(scorch * 64) + 2)
    }
  })

  it('spreads over dry grass and not over concrete, and a cold flame does nothing', () => {
    const lawn = make('lawn')
    lawn.burn({ x: 0, z: 0, radius: 0.3, temperature: 900, seconds: 2 })
    settle(lawn, 12)
    let burnt = 0
    lawn.scorch.forEach((value) => {
      if (value > 0.5) burnt++
    })
    const slab = make('concrete_slab')
    slab.burn({ x: 0, z: 0, radius: 0.3, temperature: 900, seconds: 2 })
    expect(slab.stats().burning).toBe(0)
    expect(burnt).toBeGreaterThan(100)
    const cold = make('lawn')
    cold.burn({ x: 0, z: 0, radius: 1, temperature: 100, seconds: 10 })
    expect(cold.columnAt(0, 0).scorch).toBe(0)
  })
})

describe('layout, ray and snapshot', () => {
  it('zones hold their own profile, unknown ids fall to the default, and laying again resets', () => {
    const terrain = createTerrain({ bounds: BOUNDS, layout: { surface: 'nothing_like_this', zones: [{ rect: [0, 0, 5, 5], surface: 'sand' }] } })
    expect(terrain.columnAt(-3, -3).profile).toBe('concrete_slab')
    expect(terrain.columnAt(2, 2).material).toBe('sand')
    terrain.strike('explosive', { x: 2, z: 2, energy: GRENADE })
    terrain.setLayout({ surface: 'lawn' })
    expect(terrain.heightAt(2, 2)).toBe(0)
    expect(terrain.columnAt(2, 2).material).toBe('turf')
  })

  it('a chunk is pristine until touched, and a chunk of two profiles is not', () => {
    const terrain = createTerrain({ bounds: BOUNDS, layout: { surface: 'lawn', zones: [{ rect: [-10, -10, -9, -9], surface: 'sand' }] } })
    expect(terrain.chunk(0).pristine).toBe(false)
    const middle = Math.floor(terrain.chunksZ / 2) * terrain.chunksX + Math.floor(terrain.chunksX / 2)
    expect(terrain.chunk(middle).pristine).toBe(true)
    terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE })
    expect(terrain.chunk(middle).pristine).toBe(false)
  })

  it('a ray finds the floor of a crater, not the old surface', () => {
    const terrain = make('dirt')
    terrain.strike('explosive', { x: 0, z: 0, energy: GRENADE })
    const hit = terrain.raycast([0, 5, 0], [0, -1, 0], 10)!
    expect(hit.point[1]).toBeCloseTo(terrain.heightAt(0, 0), 2)
    expect(hit.point[1]).toBeLessThan(-0.1)
  })

  it('a reset ground digs the same crater and throws the same clods as a new one', () => {
    const dig = (terrain: ReturnType<typeof make>): unknown => {
      terrain.strike('explosive', { x: 1, z: 1, energy: GRENADE })
      terrain.strike('blunt', { x: -2, z: 3, energy: 20_000 })
      settle(terrain, 2)
      return terrain.serialize()
    }
    const used = make('dirt')
    dig(used)
    used.reset()
    expect(dig(used)).toEqual(dig(make('dirt')))
  })

  it('a snapshot brings the same ground back', () => {
    const terrain = make('lawn')
    terrain.strike('explosive', { x: 1, z: 1, energy: GRENADE })
    terrain.strike('ballistic', { x: -3, z: 2, energy: PISTOL })
    const saved = JSON.parse(JSON.stringify(terrain.serialize()))
    const height = terrain.heightAt(1, 1)
    terrain.reset()
    expect(terrain.heightAt(1, 1)).toBe(0)
    terrain.load(saved)
    expect(terrain.heightAt(1, 1)).toBeCloseTo(height, 5)
    expect(terrain.marks()).toHaveLength(1)
  })

  it('a blast high in the air leaves the ground alone', () => {
    const terrain = make('dirt')
    expect(terrain.applyHit({ type: 'explosive', point: [0, 6, 0], energy: GRENADE, radius: 8 })).toBeNull()
    expect(terrain.applyHit({ type: 'explosive', point: [0, 0.2, 0], energy: GRENADE, radius: 8 })!.radius).toBeGreaterThan(0.3)
  })
})

describe('the soot of a blast', () => {
  it('a grenade on the floor blackens the ground around it by its material, fading out, and lights nothing', () => {
    const blast = (surface: string) => {
      const terrain = make(surface)
      terrain.applyHit({ type: 'explosive', point: [0, 0.3, 0], energy: 200_000, radius: 15 })
      return terrain
    }
    const slab = blast('concrete_slab')
    const lawn = blast('lawn')
    // concrete only soots (its darkest char is 0.45), turf takes more
    expect(slab.columnAt(0, 0).scorch).toBeGreaterThan(0.2)
    expect(slab.columnAt(0, 0).scorch).toBeLessThanOrEqual(0.45)
    expect(lawn.columnAt(0, 0).scorch).toBeGreaterThan(slab.columnAt(0, 0).scorch)
    expect(slab.columnAt(0.4, 0).scorch).toBeLessThan(slab.columnAt(0, 0).scorch)
    expect(slab.columnAt(1.5, 0).scorch).toBe(0)
    expect(lawn.stats().burning).toBe(0)
    // up in the air it does not reach the floor
    const high = make('concrete_slab')
    high.applyHit({ type: 'explosive', point: [0, 8, 0], energy: 200_000, radius: 15 })
    expect(high.columnAt(0, 0).scorch).toBe(0)
  })
})

describe('a round leaves the crater of its calibre', () => {
  // the same 1800 J from a 5.56 mm rifle round and a 12.7 mm round: the energy is the volume of the crater, the calibre its shape
  const ENERGY = 1800

  it('a thin round goes deeper and opens less than a thick one with the same energy', () => {
    const thin = make('concrete_slab').strike('ballistic', { x: 0, z: 0, energy: ENERGY, caliber: 5.56 })
    const thick = make('concrete_slab').strike('ballistic', { x: 0, z: 0, energy: ENERGY, caliber: 12.7 })
    expect(thin.depth).toBeGreaterThan(thick.depth * 1.3)
    expect(thick.radius).toBeGreaterThan(thin.radius)
  })

  it('without a calibre the crater keeps the shape of the material', () => {
    const plain = make('concrete_slab').strike('ballistic', { x: 0, z: 0, energy: ENERGY })
    const reference = make('concrete_slab').strike('ballistic', { x: 0, z: 0, energy: ENERGY, caliber: 7.62 })
    expect(reference.depth).toBeCloseTo(plain.depth, 6)
    expect(reference.radius).toBeCloseTo(plain.radius, 6)
  })

  it('the crater is at least two and a half calibres across', () => {
    const graze = make('concrete_slab').strike('ballistic', { x: 0, z: 0, energy: 900, caliber: 20 })
    expect(graze.radius).toBeGreaterThanOrEqual(0.025 - 1e-9)
  })

  it('a hit from the world carries its calibre to the crater', () => {
    const hitWith = (caliber: number) => make('concrete_slab').applyHit({ type: 'ballistic', point: [0, 0, 0], direction: [0, -1, 0], energy: ENERGY, caliber })
    const thin = hitWith(5.56)!
    const thick = hitWith(12.7)!
    expect(thin.depth).toBeGreaterThan(thick.depth * 1.3)
  })

  it('on a tiled floor a pistol round cracks the tile and a rifle round goes on into the subfloor', () => {
    const pistol = make('tile_floor').applyHit({ type: 'ballistic', point: [1, 0, 1], direction: [0, -1, 0], energy: PISTOL, caliber: 9 })!
    const rifle = make('tile_floor').applyHit({ type: 'ballistic', point: [1, 0, 1], direction: [0, -1, 0], energy: 3400, caliber: 7.62 })!
    expect(pistol.depth).toBeLessThan(rifle.depth)
    expect(rifle.removed.map((entry) => entry.material)).toContain('mortar')
  })
})
