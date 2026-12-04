// The air's solids (`worldAirSolids`): a step of smoke stops at a wall and on the ground, at the same point and normal as the world's ray, and asking costs no hit object per step (the air asks once per puff per frame: a new hit object per ask was most of the bytes of a smoky frame).
import { getHeapStatistics } from 'node:v8'

import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleImpl, DestructibleSpec, DestructionEvent, DestructionWorld, ObjectState } from '@adatechnology/game-destruction'
import type { SurfaceRay } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { worldAirSolids } from '../src/air-solids'

const wall = (): DestructibleSpec => ({ name: 'wall', parts: [{ id: 'wall', material: 'brick', shape: { kind: 'box', size: [4, 3, 0.2] }, position: [0, 1.5, 0] }] })
const ground = (): DestructibleSpec => ({ name: 'ground', parts: [{ id: 'ground', material: 'concrete', shape: { kind: 'box', size: [20, 0.2, 20] }, position: [0, -0.1, 0], tags: ['terrain'] }] })
/** Two boards clipped together: open the clip and split, and the back one is a loose piece. */
const boards = (): DestructibleSpec => ({
  name: 'boards',
  parts: [
    { id: 'front', material: 'wood_soft', shape: { kind: 'box', size: [1, 1, 0.04] }, position: [0, 0, 0.3] },
    { id: 'back', material: 'wood_soft', shape: { kind: 'box', size: [1, 1, 0.04] }, position: [0, 0, -0.3] },
  ],
  joints: [{ id: 'clip', a: 'front', b: 'back', kind: 'clip' }],
})

const step = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => ({ x0, y0, z0, x1, y1, z1, pad: 0, inner: 0, bodies: true })
const hitOf = () => ({ x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, d: 0 })

function scene(): { world: DestructionWorld; loose: string } {
  const world = createDestruction({ seed: 1 })
  world.add(wall(), { position: [0, 0, -2] })
  world.add(ground(), { position: [0, 0, 0] })
  const whole = world.add(boards(), { position: [3, 1, 0] })
  world.disassemble(whole, 'clip', 'hand', 10)
  const group = world.state(whole)?.groups.findIndex((names) => names.includes('back')) ?? -1
  return { world, loose: world.splitGroup(whole, group) }
}

describe('worldAirSolids: what stops the air', () => {
  it('a step into a wall stops at its face, with the face normal back toward where it came from', () => {
    const { world } = scene()
    const solid = worldAirSolids(world)
    const hit = hitOf()
    expect(solid(step(0, 1.5, -1.5, 0, 1.5, -1.95), hit, 0)).toBe(true)
    expect(hit.z).toBeCloseTo(-1.9, 6)
    expect(hit.nz).toBeCloseTo(1, 6)
  })

  it('a step into the ground stops on it', () => {
    const { world } = scene()
    const hit = hitOf()
    expect(worldAirSolids(world)(step(1, 0.1, 1, 1, -0.05, 1), hit, 0)).toBe(true)
    expect(hit.y).toBeCloseTo(0, 6)
    expect(hit.ny).toBeCloseTo(1, 6)
  })

  it('a step in open air meets nothing', () => {
    const { world } = scene()
    expect(worldAirSolids(world)(step(0, 1, 2, 0, 1.01, 2), hitOf(), 0)).toBe(false)
  })

  it('asking near a declared solid costs less than the plain world ray per step: no hit object', () => {
    const { world } = scene()
    const solid = worldAirSolids(world)
    const hit = hitOf()
    // steps of a puff along the wall, a few millimetres each, that mostly miss it (as in a room after a blast: 157 hits in 13 000 steps)
    const steps = Array.from({ length: 64 }, (_, index) => step(-1 + index * 0.03, 1.5, -1.85, -1 + index * 0.03 + 0.005, 1.5, -1.86 - (index % 8 === 0 ? 0.1 : 0)))
    const bytesPer = (ask: (index: number) => void): number => {
      // warm enough for V8 to optimise the ray (a game runs it for minutes): what is left is what the code allocates, not the interpreter
      for (let warm = 0; warm < 60000; warm++) ask(warm)
      // batches of one puff's steps, a batch a collection cut (the heap went down) left out: the median of the rest
      const perBatch: number[] = []
      for (let batch = 0; batch < 100; batch++) {
        const before = getHeapStatistics().used_heap_size
        for (let index = 0; index < steps.length; index++) ask(index)
        const grown = getHeapStatistics().used_heap_size - before
        if (grown >= 0) perBatch.push(grown / steps.length)
      }
      perBatch.sort((a, b) => a - b)
      return perBatch[Math.floor(perBatch.length / 2)] ?? Infinity
    }
    const origin: [number, number, number] = [0, 0, 0]
    const direction: [number, number, number] = [0, 0, 0]
    const plain = bytesPer((index) => {
      const s = steps[index % steps.length]!
      const length = Math.hypot(s.x1 - s.x0, s.y1 - s.y0, s.z1 - s.z0)
      origin[0] = s.x0
      origin[1] = s.y0
      origin[2] = s.z0
      direction[0] = (s.x1 - s.x0) / length
      direction[1] = (s.y1 - s.y0) / length
      direction[2] = (s.z1 - s.z0) / length
      world.raycast(origin, direction, length)
    })
    const air = bytesPer((index) => solid(steps[index % steps.length]!, hit, 0))
    console.info(`air step: ${air.toFixed(0)} B, the plain world ray: ${plain.toFixed(0)} B`)
    // measured: 330 B against 442 on Node 24 (what is left is the world ray's own scan, the same for both)
    expect(air).toBeLessThan(plain * 0.85)
  })

  it('hands the pass of the air on to a hosted body, and no pass outside one: the steps of one frame may share what the body worked out', () => {
    const world = createDestruction({ seed: 1 })
    const passes: Array<number | undefined> = []
    const spec: DestructibleSpec = { name: 'body', parts: [{ id: 'shell', material: 'steel', shape: { kind: 'box', size: [2, 2, 2] }, position: [0, 0, 0] }] }
    const body: DestructibleImpl = {
      id: 'body',
      describe: () => spec,
      hit: () => [] as DestructionEvent[],
      update: () => [] as DestructionEvent[],
      state: (): ObjectState => ({ id: 'body', position: [0, 1, 0], rotation: [0, 0, 0, 1], groups: [['shell']], destroyed: false, joints: [], parts: [] }),
      surfaceRay: (ray: SurfaceRay) => (passes.push(ray.pass), null),
    }
    world.register(body)
    const solid = worldAirSolids(world)
    solid(step(0, 1, 1.2, 0, 1, 0.9), hitOf(), 7)
    solid(step(0, 1, 1.2, 0, 1, 0.9), hitOf(), 7)
    solid(step(0, 1, 1.2, 0, 1, 0.9), hitOf(), 0)
    expect(passes).toEqual([7, 7, undefined])
  })

  it('meets a body with a proxy at its boxes, never at its drawn surface; a step from inside the proxy is let out; a small particle does not meet the body', () => {
    const world = createDestruction({ seed: 1 })
    world.add(ground(), { position: [0, 0, 0] })
    let surfaceRays = 0
    const spec: DestructibleSpec = { name: 'car', parts: [{ id: 'shell', material: 'steel', shape: { kind: 'box', size: [4, 1.4, 1.8] }, position: [0, 0.9, 0] }] }
    const car: DestructibleImpl = {
      id: 'car',
      describe: () => spec,
      hit: () => [] as DestructionEvent[],
      state: (): ObjectState => ({ id: 'car', position: [5, 0, 0], rotation: [0, 0, 0, 1], groups: [['shell']], destroyed: false, joints: [], parts: [] }),
      surfaceRay: () => (surfaceRays++, null),
      // a box turned a quarter about y: its 4 m run along z in the world
      proxy: () => PROXY,
    }
    const PROXY = [{ center: [0, 0.9, 0] as [number, number, number], half: [2, 0.7, 0.9] as [number, number, number], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] as [number, number, number, number] }]
    world.register(car, { position: [5, 0, 0] })
    const solid = worldAirSolids(world)
    const hit = hitOf()
    // along x into the side of the turned box: its face is 0.9 m from the centre
    expect(solid(step(3, 1, 0.5, 4.5, 1, 0.5), hit, 3)).toBe(true)
    expect(hit.x).toBeCloseTo(4.1, 6)
    expect(hit.nx).toBeCloseTo(-1, 6)
    // along z into its end: 2 m from the centre
    expect(solid(step(5.5, 1, -3, 5.5, 1, -1.5), hit, 0)).toBe(true)
    expect(hit.z).toBeCloseTo(-2, 6)
    expect(hit.nz).toBeCloseTo(-1, 6)
    // over its top (1.6 m): nothing
    expect(solid(step(3, 1.7, 0.5, 6, 1.7, 0.5), hitOf(), 3)).toBe(false)
    // from inside (smoke in the cabin, a fire under the hood): let out
    expect(solid(step(5, 1, 0, 6, 1, 0), hitOf(), 3)).toBe(false)
    expect(surfaceRays).toBe(0)
    // a spark (`bodies` false) goes through the car, and still stops on the ground under it
    expect(solid({ ...step(3, 1, 0.5, 4.5, 1, 0.5), bodies: false }, hitOf(), 3)).toBe(false)
    expect(solid({ ...step(5, 0.1, 0, 5, -0.1, 0), bodies: false }, hit, 3)).toBe(true)
    expect(hit.ny).toBeCloseTo(1, 6)
    expect(surfaceRays).toBe(0)
  })
})
