import { describe, expect, it } from 'vitest'

import { createDestruction, quatFromEuler } from '../src'
import type { DestructibleImpl, DestructibleSpec, DestructionWorld, ObjectState, PartSpec, Quat, Vec3 } from '../src'

/** mulberry32: the same scene and the same queries on every run. */
const seeded = (seed: number): (() => number) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const between = (random: () => number, low: number, high: number): number => low + (high - low) * random()

/** A wall of bricks along x (a structure of many parts, as a house's). */
const wall = (bricks: number): DestructibleSpec => ({
  parts: Array.from({ length: bricks }, (_, index): PartSpec => ({ id: `b${index}`, material: 'concrete', shape: { kind: 'box', size: [0.5, 0.25, 0.2] }, position: [(index % 8) * 0.5, 0.125 + Math.floor(index / 8) * 0.25, 0] })),
  joints: [],
})

const PIECE_SHAPES: ReadonlyArray<PartSpec['shape']> = [
  { kind: 'box', size: [0.3, 0.2, 0.25] },
  { kind: 'sphere', radius: 0.12 },
  { kind: 'cylinder', radius: 0.08, height: 0.3 },
]

/** A hosted body (a vehicle stand-in): a few boxes, one of which the host poses. */
const hostedBody = (id: string): DestructibleImpl => {
  const spec: DestructibleSpec = {
    name: id,
    parts: [
      { id: 'cabin', material: 'steel', shape: { kind: 'box', size: [1.8, 1.2, 4] }, position: [0, 0.9, 0] },
      { id: 'door', material: 'steel', shape: { kind: 'box', size: [0.1, 0.9, 1.1] }, position: [0.95, 0.8, 0.3] },
      { id: 'wheel', material: 'rubber', shape: { kind: 'cylinder', radius: 0.35, height: 0.25 }, position: [-0.9, 0.35, 1.3], rotation: [0, 0, Math.PI / 2] },
    ],
  }
  const state = (): ObjectState => ({ id, position: [0, 0, 0], rotation: [0, 0, 0, 1], parts: [], joints: [], groups: [], destroyed: false })
  return { id, describe: () => spec, hit: () => [], update: () => [], state, reset: () => undefined, serialize: () => ({}), load: () => undefined }
}

const yaw = (radians: number): Quat => quatFromEuler(0, radians, 0)

/** Walls, loose pieces and two hosted bodies scattered over an 18 m square, the same for one seed. */
const buildScene = (seed: number, broadPhase: boolean): { world: DestructionWorld; pieces: string[] } => {
  const random = seeded(seed)
  const world = createDestruction({ seed: 3, broadPhase })
  for (let index = 0; index < 12; index++) {
    world.add(wall(16 + Math.floor(random() * 24)), { id: `wall${index}`, position: [between(random, -9, 9), 0, between(random, -9, 9)], rotation: yaw(between(random, 0, Math.PI)) })
  }
  const pieces: string[] = []
  for (let index = 0; index < 80; index++) {
    const shape = PIECE_SHAPES[index % PIECE_SHAPES.length]!
    const rotation = quatFromEuler(between(random, -1, 1), between(random, -3, 3), between(random, -1, 1))
    const id = world.add({ parts: [{ id: 'body', material: 'wood_soft', shape, position: [0, 0, 0] }], joints: [] }, { id: `piece${index}`, position: [between(random, -9, 9), between(random, 0, 2), between(random, -9, 9)], rotation })
    pieces.push(id)
  }
  world.register(hostedBody('car0'), { position: [between(random, -10, 10), 0, between(random, -10, 10)], rotation: yaw(between(random, 0, Math.PI)) })
  world.register(hostedBody('car1'), { position: [between(random, -10, 10), 0, between(random, -10, 10)], rotation: yaw(between(random, 0, Math.PI)) })
  world.setPartPose('car1', 'door', [1.5, 0.8, 0.9], [0, 1.1, 0])
  return { world, pieces }
}

interface Query {
  readonly box: { readonly min: Vec3; readonly max: Vec3 }
  readonly direction: Vec3
  readonly distance: number
  readonly options: { readonly ignore?: string; readonly spacing?: number }
}

const randomQueries = (seed: number, count: number, pieces: readonly string[]): Query[] => {
  const random = seeded(seed)
  return Array.from({ length: count }, (): Query => {
    const centre: Vec3 = [between(random, -10, 10), between(random, 0, 2.5), between(random, -10, 10)]
    const half = between(random, 0.03, 0.4)
    const direction: Vec3 = [between(random, -1, 1), between(random, -0.6, 0.6), between(random, -1, 1)]
    const ignore = random() < 0.5 ? pieces[Math.floor(random() * pieces.length)] : undefined
    return {
      box: { min: [centre[0] - half, centre[1] - half, centre[2] - half], max: [centre[0] + half, centre[1] + half, centre[2] + half] },
      direction,
      distance: between(random, 0.05, 8),
      options: { ...(ignore === undefined ? {} : { ignore }), spacing: between(random, 0.05, 0.3) },
    }
  })
}

describe('sweepBox broad phase', () => {
  it('finds exactly the hit the brute force finds, over many random sweeps among walls, pieces and hosted bodies', () => {
    for (const seed of [7, 21, 99]) {
      const broad = buildScene(seed, true)
      const brute = buildScene(seed, false)
      let hits = 0
      let saved = 0
      for (const query of randomQueries(seed * 31, 500, broad.pieces)) {
        const expected = brute.world.sweepBox(query.box, query.direction, query.distance, query.options)
        const found = broad.world.sweepBox(query.box, query.direction, query.distance, query.options)
        expect(found).toEqual(expected)
        if (expected) hits++
        saved += brute.world.sweepProbe().objectVisits - broad.world.sweepProbe().objectVisits
        expect(broad.world.sweepProbe().shapeTests).toBeLessThanOrEqual(brute.world.sweepProbe().shapeTests)
      }
      // the scene is dense enough that the comparison means something, and the broad phase does cut the work
      expect(hits).toBeGreaterThan(100)
      expect(saved).toBeGreaterThan(0)
    }
  })

  it('looks only at the objects near the sweep, not at every object of the world, and still finds what the brute force finds', () => {
    // a room's worth of small pieces spread over 120 m, as the debris of a blast in a house: a short sweep among them
    const scene = (broadPhase: boolean): DestructionWorld => {
      const world = createDestruction({ broadPhase })
      for (let index = 0; index < 300; index++) world.add({ parts: [{ id: 'body', material: 'wood_soft', shape: { kind: 'box', size: [0.3, 0.2, 0.25] }, position: [0, 0, 0] }], joints: [] }, { id: `piece${index}`, position: [(index % 20) * 6 - 60, 0.5, Math.floor(index / 20) * 6 - 45], rotation: [0, 0, 0, 1] })
      return world
    }
    const broad = scene(true)
    const brute = scene(false)
    const box = { min: [-0.1, 0.4, 0.9] as Vec3, max: [0.1, 0.6, 1.1] as Vec3 }
    const expected = brute.sweepBox(box, [0, 0, -1], 4)
    expect(expected?.object).toBe('piece150')
    expect(broad.sweepBox(box, [0, 0, -1], 4)).toEqual(expected)
    expect(broad.sweepProbe().broadVisits).toBeGreaterThan(0)
    expect(broad.sweepProbe().broadVisits).toBeLessThan(20)
  })

  it('the ray grid is as fine as the short queries it serves: a short ray among debris 0.8 m apart looks at the few around it', () => {
    // the debris of a blast lies a hand apart; the air's steps and a piece's slide are a few centimetres long: a cell far wider than they are names every
    // piece of a room's corner to each of them
    const world = createDestruction()
    for (let ix = 0; ix < 10; ix++)
      for (let iz = 0; iz < 10; iz++)
        world.add({ parts: [{ id: 'body', material: 'wood_soft', shape: { kind: 'box', size: [0.3, 0.2, 0.25] }, position: [0, 0, 0] }], joints: [] }, { id: `piece${ix}_${iz}`, position: [ix * 0.8 + 0.1, 0.5, iz * 0.8 + 0.1], rotation: [0, 0, 0, 1] })
    const box = { min: [3.3, 0.45, 3.3] as Vec3, max: [3.4, 0.55, 3.4] as Vec3 }
    world.sweepBox(box, [1, 0, 0], 0.05)
    expect(world.sweepProbe().broadVisits).toBeGreaterThan(0)
    expect(world.sweepProbe().broadVisits).toBeLessThanOrEqual(4)
  })

  it('never tries the shapes of an object or a hosted body whose bounds the sweep does not reach', () => {
    const scene = (broadPhase: boolean): DestructionWorld => {
      const world = createDestruction({ broadPhase })
      world.add(wall(40), { id: 'near', position: [-1, 0, -3], rotation: [0, 0, 0, 1] })
      world.add(wall(40), { id: 'far', position: [20, 0, 20], rotation: [0, 0, 0, 1] })
      world.register(hostedBody('car'), { position: [-20, 0, 15], rotation: [0, 0, 0, 1] })
      return world
    }
    const box = { min: [-0.2, 0.3, -0.2] as Vec3, max: [0.2, 0.7, 0.2] as Vec3 }
    const broad = scene(true)
    const brute = scene(false)
    expect(broad.sweepBox(box, [0, 0, -1], 5)?.object).toBe('near')
    expect(brute.sweepBox(box, [0, 0, -1], 5)?.object).toBe('near')
    expect(broad.sweepProbe().shapeTested).toEqual(['near'])
    // without the broad phase every ray tries every part of the hosted body: the probe sees it
    expect(brute.sweepProbe().shapeTested).toContain('car')
    expect(broad.sweepProbe().objectVisits).toBeLessThan(brute.sweepProbe().objectVisits)
    expect(broad.sweepProbe().partVisits).toBeLessThan(brute.sweepProbe().partVisits)
  })

  it('follows an object that moves, and a part posed elsewhere: the cached bounds never keep the old place', () => {
    const world = createDestruction()
    world.add(wall(8), { id: 'wall', position: [-1, 0, -3], rotation: [0, 0, 0, 1] })
    world.add(wall(8), { id: 'mover', position: [-1, 0, -6], rotation: [0, 0, 0, 1] })
    const box = { min: [-0.2, 0.05, -0.2] as Vec3, max: [0.2, 0.2, 0.2] as Vec3 }
    expect(world.sweepBox(box, [0, 0, -1], 8)?.object).toBe('wall')
    world.setTransform('wall', [30, 0, 30], [0, 0, 0, 1])
    expect(world.sweepBox(box, [0, 0, -1], 8)?.object).toBe('mover')
    world.setTransform('mover', [30, 0, -30], [0, 0, 0, 1])
    expect(world.sweepBox(box, [0, 0, -1], 8)).toBeNull()
    world.setTransform('wall', [-1, 0, -2], [0, 0, 0, 1])
    const back = world.sweepBox(box, [0, 0, -1], 8)
    expect(back?.object).toBe('wall')
    expect(back?.distance).toBeCloseTo(1.7, 2)
    // a brick posed into the way (the object's sphere grows to take it in)
    world.setPartPose('mover', 'b0', [-30, 0.125, 29], [0, 0, 0])
    const posed = world.sweepBox(box, [0, 0, -1], 8)
    expect(posed?.object).toBe('mover')
    expect(posed?.part).toBe('b0')
  })

  it('skips the surface of a hosted body a ray misses the box of, and finds the same surface hit as the brute force', () => {
    /** A vehicle stand-in: its boxes only say where to look; the drawn surface (`surfaceRay`) is a sphere inside the cabin, and each call is counted. */
    const vehicleLike = (): DestructibleImpl & { surfaceCalls: number; shapeReads: number } => {
      const body = hostedBody('sedan')
      const counted = {
        ...body,
        surfaceCalls: 0,
        shapeReads: 0,
        describe: () => spec,
        surfaceRay: (ray: { origin: Vec3; direction: Vec3; maxDistance: number }) => {
          counted.surfaceCalls++
          const centre: Vec3 = [4, 0.9, 4]
          const offset: Vec3 = [ray.origin[0] - centre[0], ray.origin[1] - centre[1], ray.origin[2] - centre[2]]
          const b = offset[0] * ray.direction[0] + offset[1] * ray.direction[1] + offset[2] * ray.direction[2]
          const c = offset[0] ** 2 + offset[1] ** 2 + offset[2] ** 2 - 0.6 * 0.6
          const disc = b * b - c
          if (disc < 0) return null
          const t = -b - Math.sqrt(disc)
          if (t < 0 || t > ray.maxDistance) return null
          const point: Vec3 = [ray.origin[0] + ray.direction[0] * t, ray.origin[1] + ray.direction[1] * t, ray.origin[2] + ray.direction[2] * t]
          const length = Math.hypot(point[0] - centre[0], point[1] - centre[1], point[2] - centre[2])
          return { part: 'cabin', point, normal: [(point[0] - centre[0]) / length, (point[1] - centre[1]) / length, (point[2] - centre[2]) / length] as Vec3, distance: t, pathLen: 0.02 }
        },
      }
      // the parts count how often their shape is read: a ray tried against a part box reads it
      const spec: DestructibleSpec = {
        ...body.describe(),
        parts: body.describe().parts.map((part) => {
          const copy = { ...part }
          Object.defineProperty(copy, 'shape', { get: () => { counted.shapeReads++; return part.shape }, enumerable: true })
          return copy
        }),
      }
      return counted
    }
    const scene = (broadPhase: boolean): { world: DestructionWorld; sedan: ReturnType<typeof vehicleLike> } => {
      const world = createDestruction({ broadPhase })
      world.add(wall(24), { id: 'wall', position: [-2, 0, -3], rotation: [0, 0, 0, 1] })
      const sedan = vehicleLike()
      world.register(sedan, { position: [4, 0, 4], rotation: [0, 0, 0, 1] })
      world.setPartPose('sedan', 'door', [1.6, 0.8, 0.9], [0, 1.2, 0])
      // a body with no surface of its own answers by its boxes: a box the broad phase cut short would show in the hit
      world.register(hostedBody('van'), { position: [-1, 0, 6], rotation: yaw(0.7) })
      return { world, sedan }
    }
    const broad = scene(true)
    const brute = scene(false)
    const random = seeded(5)
    let surfaceHits = 0
    let boxHits = 0
    for (let index = 0; index < 1200; index++) {
      const origin: Vec3 = [between(random, -6, 10), between(random, 0, 3), between(random, -6, 10)]
      // two rays in three aim at the car or the van, so their hits are many
      const at: Vec3 = index % 3 === 0 ? [4, 0, 4] : [-1, 0, 6]
      const target: Vec3 = [at[0] + between(random, -2.5, 2.5), between(random, 0, 1.8), at[2] + between(random, -2.5, 2.5)]
      const direction: Vec3 = index % 3 !== 2 ? [target[0] - origin[0], target[1] - origin[1], target[2] - origin[2]] : [between(random, -1, 1), between(random, -0.5, 0.5), between(random, -1, 1)]
      const maxDistance = random() < 0.2 ? Infinity : between(random, 0.5, 12)
      const expected = brute.world.raycast(origin, direction, maxDistance)
      expect(broad.world.raycast(origin, direction, maxDistance)).toEqual(expected)
      if (expected?.object === 'sedan') surfaceHits++
      if (expected?.object === 'van') boxHits++
    }
    expect(surfaceHits).toBeGreaterThan(20)
    expect(boxHits).toBeGreaterThan(40)
    // the surface is asked exactly as often as before: only rays that reach a part box ever got there
    expect(broad.sedan.surfaceCalls).toBe(brute.sedan.surfaceCalls)
    // a ray that misses the body's box neither asks its surface nor tries its parts
    const calls = broad.sedan.surfaceCalls
    const reads = broad.sedan.shapeReads
    for (let index = 0; index < 50; index++) expect(broad.world.raycast([-6, 1, -6 + index * 0.01], [-1, 0, 0], 20)).toBeNull()
    expect(broad.sedan.surfaceCalls).toBe(calls)
    expect(broad.sedan.shapeReads).toBe(reads)
    const bruteReads = brute.sedan.shapeReads
    for (let index = 0; index < 50; index++) brute.world.raycast([-6, 1, -6 + index * 0.01], [-1, 0, 0], 20)
    expect(brute.sedan.shapeReads - bruteReads).toBeGreaterThanOrEqual(50 * 3)
    // the box follows the body: moved into the way, the same miss now meets it
    broad.world.setTransform('sedan', [-12, 0, -6], [0, 0, 0, 1])
    brute.world.setTransform('sedan', [-12, 0, -6], [0, 0, 0, 1])
    const moved = broad.world.raycast([-6, 1, -6], [-1, 0, 0], 20)
    expect(moved).toEqual(brute.world.raycast([-6, 1, -6], [-1, 0, 0], 20))
    expect(broad.sedan.surfaceCalls).toBeGreaterThan(calls)
  })

  it('a ray inside the box of a hosted body of many parts tries only the parts whose box it crosses, and meets what the brute force meets', () => {
    /** A car of 48 small boxes (a body hosted as its drawn pieces are), each counting the reads of its shape: a ray tried against a part reads it. */
    const manyParts = (id: string): DestructibleImpl & { shapeReads: number } => {
      const body = hostedBody(id)
      const parts: PartSpec[] = []
      for (let index = 0; index < 48; index++) {
        const shape: PartSpec['shape'] = index % 5 === 0 ? { kind: 'cylinder', radius: 0.18, height: 0.2 } : index % 9 === 0 ? { kind: 'sphere', radius: 0.16 } : { kind: 'box', size: [0.42, 0.3, 0.9] }
        const part: PartSpec = { id: `p${index}`, material: 'steel', shape, position: [-0.75 + (index % 4) * 0.5, 0.2 + (Math.floor(index / 4) % 3) * 0.35, -2 + Math.floor(index / 12) * 1.05], ...(index % 7 === 0 ? { rotation: [0.2, 0.4, 0.1] as Vec3 } : {}) }
        parts.push(part)
      }
      const counted = { ...body, shapeReads: 0, describe: () => spec }
      const spec: DestructibleSpec = {
        ...body.describe(),
        parts: parts.map((part) => {
          const copy = { ...part }
          Object.defineProperty(copy, 'shape', { get: () => { counted.shapeReads++; return part.shape }, enumerable: true })
          return copy
        }),
      }
      return counted
    }
    const scene = (broadPhase: boolean): { world: DestructionWorld; car: ReturnType<typeof manyParts> } => {
      const world = createDestruction({ broadPhase })
      world.add(wall(24), { id: 'wall', position: [-2, 0, -4], rotation: [0, 0, 0, 1] })
      const car = manyParts('car')
      world.register(car, { position: [1, 0, 1], rotation: yaw(0.3) })
      world.setPartPose('car', 'p13', [0.3, 1.6, 0.2], [0.1, 0.9, 0])
      return { world, car }
    }
    const broad = scene(true)
    const brute = scene(false)
    const random = seeded(11)
    let hits = 0
    let pass = 0
    const steps = (count: number, centre: Vec3): void => {
      pass++
      for (let index = 0; index < count; index++) {
        // the steps of smoke over a burning car: short, from inside and around its box and the column over it
        const origin: Vec3 = [centre[0] + between(random, -1.6, 1.6), between(random, -0.1, 2.4), centre[2] + between(random, -2.8, 2.8)]
        const direction: Vec3 = [between(random, -0.5, 0.5), between(random, -0.4, 1), between(random, -0.5, 0.5)]
        const maxDistance = index % 50 === 0 ? Infinity : between(random, 0.02, 0.4)
        const options = index % 2 === 0 ? { pass } : undefined
        const expected = brute.world.raycast(origin, direction, maxDistance, options)
        expect(broad.world.raycast(origin, direction, maxDistance, options)).toEqual(expected)
        if (expected?.object === 'car') hits++
      }
    }
    const readsBefore = broad.car.shapeReads
    const bruteBefore = brute.car.shapeReads
    steps(1500, [1, 0, 1])
    expect(hits).toBeGreaterThan(80)
    // the brute force reads every part of the body for each ray that reaches its box; with the part boxes a ray reads a handful (and the boxes once)
    const read = broad.car.shapeReads - readsBefore
    const bruteRead = brute.car.shapeReads - bruteBefore
    expect(bruteRead).toBeGreaterThan(1500 * 20)
    expect(read).toBeLessThan(bruteRead / 8)
    // the part boxes follow a part posed where the body stands still, and then the body moved: every answer is still the brute force's
    for (const world of [broad.world, brute.world]) world.setPartPose('car', 'p30', [0.2, 2.1, -0.4], [0.3, 0, 0.5])
    const posedHits = (): number => {
      let met = 0
      for (let index = 0; index < 800; index++) {
        const origin: Vec3 = [1 + between(random, -0.9, 0.9), 2.6, 1 + between(random, -0.9, 0.9)]
        const expected = brute.world.raycast(origin, [0, -1, 0], 0.45, { pass })
        expect(broad.world.raycast(origin, [0, -1, 0], 0.45, { pass })).toEqual(expected)
        if (expected?.part === 'p30') met++
      }
      return met
    }
    expect(posedHits()).toBeGreaterThan(8)
    for (const world of [broad.world, brute.world]) world.setTransform('car', [-3, 0.2, 2], yaw(-0.8))
    hits = 0
    steps(1500, [-3, 0, 2])
    expect(hits).toBeGreaterThan(80)
  })

  it('a hosted body that keeps its spec but lists other parts is read again: the part boxes never answer for a list they were not made from', () => {
    const spec: { name: string; parts: PartSpec[]; joints?: [] } = { name: 'cart', parts: [{ id: 'low', material: 'steel', shape: { kind: 'box', size: [1, 0.4, 1] }, position: [0, 0.2, 0] }] }
    const body: DestructibleImpl = { ...hostedBody('cart'), describe: () => spec as DestructibleSpec }
    const world = createDestruction()
    world.register(body, { position: [0, 0, 0], rotation: [0, 0, 0, 1] })
    expect(world.raycast([0, 3, 0], [0, -1, 0], 5)?.part).toBe('low')
    // the same object, a new list: a tall part first, the low one after it
    spec.parts = [{ id: 'tall', material: 'steel', shape: { kind: 'box', size: [0.3, 2, 0.3] }, position: [0, 1, 0] }, spec.parts[0]!]
    expect(world.raycast([0, 3, 0], [0, -1, 0], 5)?.part).toBe('tall')
    expect(world.raycast([0.4, 3, 0.4], [0, -1, 0], 5)?.part).toBe('low')
  })

  it('keeps leaving out what a raycast asks to skip, with the broad phase as without it', () => {
    for (const seed of [3, 17]) {
      const broad = buildScene(seed, true)
      const brute = buildScene(seed, false)
      const random = seeded(seed * 7)
      let hits = 0
      for (let index = 0; index < 400; index++) {
        const origin: Vec3 = [between(random, -10, 10), between(random, 0, 2.5), between(random, -10, 10)]
        const direction: Vec3 = [between(random, -1, 1), between(random, -0.6, 0.6), between(random, -1, 1)]
        const options = { minObjectRadius: index % 2 === 0 ? 0.3 : 0, skipLoose: index % 3 === 0 }
        const expected = brute.world.raycast(origin, direction, 12, options)
        expect(broad.world.raycast(origin, direction, 12, options)).toEqual(expected)
        // a piece is smaller than 0.3 m: asked to skip small objects, the ray never stops on one
        if (options.minObjectRadius > 0 && expected) expect(expected.object.startsWith('piece')).toBe(false)
        if (expected) hits++
      }
      expect(hits).toBeGreaterThan(25)
    }
  })
})
