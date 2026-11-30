import { createHash } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { assemblyPart, createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent, JointSpec, PartSpec, Quat, Vec3 } from '../src'
import { planeAxes, unitGrid, unitRowsWithin } from '../src/breach'
import { nonFinitePaths } from '../../../test-support/non-finite'
import { houseSpec } from './wall-helpers'

/**
 * A casing blast wears the same joints and chips the same units hit after hit: what depends only on a part (a joint's overlap length, the units of a wall near
 * the blow) is kept between hits. The hashes were recorded on the code that measured both again at every hit (the same events, in the same order, and the same
 * world), so a cache that goes stale, or a scan that skips a unit it should have visited, changes one. Record them again only for a change meant to alter what a
 * blast does, never to make this test pass: `PRINT_CASING_HASH=1` prints the hash of each case.
 */
const CHARGES = {
  m67: { energy: 200000, radius: 15, charge: { tnt: 0.24, casing: { mass: 0.19, material: 'steel', fragments: 1000, chargeMass: 0.18, gurneyVelocity: 2700 } } },
  pipe_bomb: { energy: 43200, radius: 10, charge: { tnt: 0.15, casing: { mass: 0.35, material: 'steel', fragments: 60, chargeMass: 0.15, gurneyVelocity: 2000, geometry: 'cylinder' } } },
} as const

/** A long brick wall on a ground beam and two cast pillars: a joint far longer than the reach of one blow, units to chip along it. */
const longWallSpec = (): DestructibleSpec => {
  const wall = assemblyPart('brick_wall_plastered', { id: 'wall', width: 8, height: 2.8, position: [0, 1.4, 0] })
  const parts: PartSpec[] = [
    { id: 'beam', material: 'concrete', anchored: true, structure: { role: 'foundation' }, shape: { kind: 'box', size: [8, 0.3, 0.2] }, position: [0, -0.15, 0] },
    { ...wall, structure: { role: 'wall' } },
    { id: 'pillar_west', material: 'concrete', structure: { role: 'column' }, shape: { kind: 'box', size: [0.2, 2.8, 0.2] }, position: [-4, 1.4, 0] },
    { id: 'pillar_east', material: 'concrete', structure: { role: 'column' }, shape: { kind: 'box', size: [0.2, 2.8, 0.2] }, position: [4, 1.4, 0] },
  ]
  const joints: JointSpec[] = [
    { a: 'wall', b: 'beam', kind: 'mortar', bears: 'a_on_b' },
    { a: 'pillar_west', b: 'beam', kind: 'rebar', bears: 'a_on_b' },
    { a: 'pillar_east', b: 'beam', kind: 'rebar', bears: 'a_on_b' },
    { a: 'wall', b: 'pillar_west', kind: 'mortar', bears: false },
    { a: 'wall', b: 'pillar_east', kind: 'mortar', bears: false },
  ]
  return { parts, joints }
}

type Scenario = { readonly spec: () => DestructibleSpec; readonly blasts: readonly Vec3[]; readonly moved: { readonly position: Vec3; readonly rotation: Quat; readonly then: Vec3 }; readonly posed: { readonly part: string; readonly position: Vec3 } }

const quatAbout = (axis: Vec3, angle: number): Quat => {
  const length = Math.hypot(...axis)
  const s = Math.sin(angle / 2) / length
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]
}

/** A turn about no axis of the world: the world box of a turned part is not the turned box of its own, so a length kept from before it is wrong. */
const SKEW = quatAbout([0.3, 1, 0.2], 0.61)

const SCENARIOS: Record<string, Scenario> = {
  house: { spec: houseSpec, blasts: [[0, 1.5, -3], [-2.4, 1, 2.5]], moved: { position: [3, 0.2, -1], rotation: SKEW, then: [3.5, 1.5, -3] }, posed: { part: 'wall_back', position: [0.01, 1.2, -1.79] } },
  longWall: { spec: longWallSpec, blasts: [[-2, 1.2, 0.8], [2.5, 1.4, -0.8]], moved: { position: [1, 0, 2], rotation: SKEW, then: [2, 1.4, 2.7] }, posed: { part: 'pillar_east', position: [4.01, 1.1, 0.005] } },
}

/** Fragment ids carry a counter shared by every world of the process (`#t<N>-`): numbered here by first appearance, so a hash does not depend on what ran before. */
const hashOf = (parts: readonly string[]): string => {
  const order = new Map<string, number>()
  const text = parts.join('\n').replace(/#t(\d+)-/g, (_match, counter: string) => {
    if (!order.has(counter)) order.set(counter, order.size)
    return `#t${order.get(counter)}-`
  })
  return createHash('sha256').update(text).digest('hex')
}

const run = (scenarioName: string, chargeName: keyof typeof CHARGES, seed: number): { hash: string; events: DestructionEvent[]; state: unknown } => {
  const scenario = SCENARIOS[scenarioName]!
  const charge = CHARGES[chargeName]
  const world = createDestruction({ seed })
  const id = world.add(scenario.spec())
  const events: DestructionEvent[] = []
  world.on('*', (event) => events.push(event))
  const log: string[] = []
  const blast = (point: Vec3): void => {
    world.explode(point, charge.energy, charge.radius, 'player', { charge: charge.charge as never })
    for (let step = 0; step < 5; step++) world.update(0.1)
    log.push(JSON.stringify(world.serialize()))
  }
  for (const point of scenario.blasts) blast(point)
  world.setPartPose(id, scenario.posed.part, scenario.posed.position)
  blast(scenario.blasts[0]!)
  world.setTransform(id, scenario.moved.position, scenario.moved.rotation)
  blast(scenario.moved.then)
  log.push(JSON.stringify(events))
  return { hash: hashOf(log), events, state: world.serialize() }
}

/** V8 changed the last bit of `Math.pow` between Node 22 and 24 (the CI's `goldens-node-24`): the house, whose materials go through it, has a hash for each. */
const NEWER_POW = Number(process.versions.node.split('.')[0]) >= 24

// the torn pieces are numbered by each world (`DestructionSnapshot.tears`), not by one counter of the process: the hashes no longer hang on the tests run before
const PINNED: Record<string, string> = {
  'house/m67/3': NEWER_POW ? '1b90713c9257f824536ae270117867b425a45846ed1f4fb406604a066480e6eb' : '0a7c6ffa708a0d855ae91fd6bb12557688508c9682910d51391e8fa6629a4ee7',
  'house/m67/11': NEWER_POW ? 'e16db6cf499db9ce5ba40ef3d9daa1c97c2713dd47926c9923ceecc8ef5833c8' : '7b333ba584cab5cef4ed4e4fcaede9e41c7ebd587038be186063e3a8c483fec2',
  'house/pipe_bomb/3': NEWER_POW ? '5d235fdad9433d5de5ba6a830d17722f50028d2ada7bc2690bb0a926524fa4a4' : 'beb6803894167e176a9efe0a172adbd6c2391d4926f720c9cbe936374faa028c',
  'house/pipe_bomb/11': NEWER_POW ? 'fe9412f9c107ce11d807b84c895b050549b8ef83b4dc8ea2a6194320a14f9dcd' : 'c06913f453841e29efbc912229f80a2af134f04372723393d02351f94f1c3833',
  'longWall/m67/3': '62c925e79329b7ed42b37488f5c57d3f37829f2050e4daf5198664b4e0c462aa',
  'longWall/m67/11': 'f36ddcde8511544be9785a33efdb3aa376bd52afa9f4ef81a5c55dfdb9878536',
  'longWall/pipe_bomb/3': '251134d9205135d826f5f3d25cecbb347d6febabc2076fb202b516b5c98b1f57',
  'longWall/pipe_bomb/11': '96a63f8a11a01dbd43d2b3b8a431923ff4dc657c929c8708312453e89ddd68c6',
}

describe('a casing blast measures the same as measuring everything again at every hit', () => {
  for (const scenarioName of Object.keys(SCENARIOS)) {
    for (const chargeName of Object.keys(CHARGES) as Array<keyof typeof CHARGES>) {
      for (const seed of [3, 11]) {
        const key = `${scenarioName}/${chargeName}/${seed}`
        it(`${key}: two blasts, a part posed, then the object turned and moved`, () => {
          const { hash, events, state } = run(scenarioName, chargeName, seed)
          if (process.env.PRINT_CASING_HASH) console.log(`[HASH] ${key} ${hash} events=${events.length} chips=${events.filter((e) => e.type === 'chip').length}`)
          expect(nonFinitePaths(state)).toEqual([])
          expect(nonFinitePaths(events)).toEqual([])
          expect(hash).toBe(PINNED[key])
        })
      }
    }
  }
})

describe('the rows of a unit grid that can be within reach of a blow', () => {
  const lcg = (seed: number) => {
    let state = seed
    return (): number => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  }
  const GRIDS = [
    { name: 'running bond', dims: [4.5, 0.2, 2.8] as Vec3, thin: 1, units: { size: [0.19, 0.09] as [number, number], bond: 'running' as const } },
    { name: 'stack, merged', dims: [8, 2.8, 0.2] as Vec3, thin: 2, units: { size: [0.1, 0.1] as [number, number], bond: 'stack' as const } },
    { name: 'thin along x', dims: [0.2, 3, 5] as Vec3, thin: 0, units: { size: [0.3, 0.12] as [number, number], bond: 'running' as const } },
  ]
  for (const grid of GRIDS) {
    it(`${grid.name}: every unit within reach is visited, once, in ascending order`, () => {
      const cells = unitGrid(grid.dims, grid.thin, grid.units as never, 400)
      const [u, v] = planeAxes(grid.thin)
      const next = lcg(7)
      for (let trial = 0; trial < 400; trial++) {
        const point: Vec3 = [0, 0, 0]
        point[u] = (next() - 0.5) * grid.dims[u] * 1.4
        point[v] = (next() - 0.5) * grid.dims[v] * 1.4
        const radius = next() < 0.1 ? 0 : next() * 1.2
        const visited = unitRowsWithin(cells, grid.thin, point, radius).flatMap(([from, to]) => Array.from({ length: to - from }, (_, k) => from + k))
        expect(visited).toEqual([...visited].sort((a, b) => a - b))
        expect(new Set(visited).size).toBe(visited.length)
        const reference = cells.flatMap((cell, i) => (Math.hypot(Math.max(0, Math.abs(point[u]! - cell.center[u]!) - cell.size[u]! / 2), Math.max(0, Math.abs(point[v]! - cell.center[v]!) - cell.size[v]! / 2)) > radius ? [] : [i]))
        expect(visited.filter((i) => reference.includes(i))).toEqual(reference)
      }
    })
    it(`${grid.name}: a point or a radius that is not finite leaves the whole grid to visit`, () => {
      const cells = unitGrid(grid.dims, grid.thin, grid.units as never, 400)
      const [u, v] = planeAxes(grid.thin)
      for (const [axis, bad] of [[u, NaN], [v, NaN], [u, Infinity], [v, -Infinity]] as const) {
        const point: Vec3 = [0, 0, 0]
        point[axis] = bad
        expect(unitRowsWithin(cells, grid.thin, point, 0.5)).toEqual([[0, cells.length]])
      }
      expect(unitRowsWithin(cells, grid.thin, [0, 0, 0], NaN)).toEqual([[0, cells.length]])
      expect(unitRowsWithin(cells, grid.thin, [0, 0, 0], Infinity)).toEqual([[0, cells.length]])
    })
  }
})
