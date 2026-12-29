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
// recorded again when a blast came to loosen only the joints within the stretch it breaks of a long part, not every joint of it (the roof's rafters lost their far bolts), and when a
// brittle plate came to break at its elastic limit (`failureWork`: the house's panes and tiles), and when a round came to meet a solid part's depth across the face it came in by
// (`solidDepthAlong`: the turned object's hashes; the unturned cases did not change), and when a crater in a bare face came to say the face it is in (`normal` of its
// `spall`) and to be as wide as the one a round breaks through a unit (`craterAcross`), bugs-rua R34: the events alone changed, the same in number and order; and when a
// hole came to say its round's caliber and how deep it went (`Hole.caliber`, `penetration`: the modified NDRC's depth, through `Math.pow`, gives longWall/m67/3 one
// hash for each Node too): without those two fields every hash is the one before; and the pipe bomb's again when the weight a column cast in blocks carries through a place came to be that of its blocks
// still standing over it (`standingAbove`), not its length's share: the bars bared over a crushed stretch carry none of it; and when brick got a shot value of its own
// (`hits.ballistic.unitJoules`, FM 3-06.11): the casing fragments take a few units out of the walls, not the 40 to 111 they took
const PINNED: Record<string, string> = {
  'house/m67/3': '26681c151168a30cfecfbed8c74b2e97ad0e5799b44b85c605802dd4b59e3f96',
  'house/m67/11': NEWER_POW ? '6406c45f574ebb5264c75099bb758b1fc21421f44cc1ce90a9c7245e8f644216' : 'e0eb91f74a7d10eb1128ce6cb2e33d081cfd0eb647c3487931b6df23bbe49299',
  'house/pipe_bomb/3': NEWER_POW ? 'fdebe011fa2c20c86fa38aaf1086ae37b08aaac5d0b5fb208dc5a71970a25fa5' : 'a9ac3f8bd0db6775f3f6b3375ac5c355e2f2dec1409165124bb38bfaa08177f7',
  'house/pipe_bomb/11': NEWER_POW ? '56eacd61cbdd3b32b5c1e08fdc1311cd24096d3810b4bcd0d33c4ac3ceba378f' : '1c03fba7d8d50430e64118a3ff81305d3a514d3291567a3f2853ea163fb27fe0',
  'longWall/m67/3': NEWER_POW ? '44550fe425c8703f81079928dbd7ec8815b28a2dc1732713b64b9f6ea45ce33f' : '60ed9f39b68e8da892db67e5f3e561fc4421b51f147a038e38acfed0712f97ea',
  'longWall/m67/11': 'ff7e59777f9a6d577f49d6d6dc58eee9efb0d9616667516414fccadaece5026b',
  'longWall/pipe_bomb/3': 'd841f3d43770dfe7fdb9e581890c79f4a79b143b733da4993eee052b2ec0be36',
  'longWall/pipe_bomb/11': 'a53588cb6f2e7818f70d9b4ae4d8c5c42671daaa98141b211b9bba3d3187172c',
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
