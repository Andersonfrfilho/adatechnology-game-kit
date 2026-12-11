import { describe, expect, it } from 'vitest'

import type { BodyId, RayHit } from '@adatechnology/game-physics'
import { createJoltEngine } from '../src/index'
import type { JoltWorld } from '../src/index'
import { report } from './scenes'

/**
 * A ground height field is thousands of triangles. A query that met it kept one result per triangle in the wasm heap (3.5 to 4.7 MB a call) and a launcher fired on the
 * terrain area aborted with `Aborted(OOM)`. The queries now hand back one hit per body and keep nothing per triangle.
 */
const SIZE = 257
const CELL = 0.25
const GROUND_HEIGHT = (x: number, z: number): number => 0.15 * Math.sin(x * 0.7) * Math.cos(z * 0.5)

const build = async (): Promise<{ world: JoltWorld; ground: BodyId; crate: BodyId }> => {
  const world = (await createJoltEngine()).createWorld({ maxBodies: 256 }) as JoltWorld
  const heights = new Float32Array(SIZE * SIZE)
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) heights[z * SIZE + x] = GROUND_HEIGHT(x * CELL, z * CELL)
  const centre = (SIZE * CELL) / 2
  const ground = world.createBody({ shape: { kind: 'heightfield', origin: [0, 0, 0], cell: CELL, size: SIZE, heights }, motion: 'static', position: [0, 0, 0], user: 0 })
  const crate = world.createBody({ shape: { kind: 'box', half: [0.4, 0.4, 0.4] }, motion: 'static', position: [centre + 3, 1, centre], user: 1 })
  return { world, ground, crate }
}

describe('queries over a big ground answer one hit per body', () => {
  it('overlapSphere of 12 m returns the ground once and the crate once', async () => {
    const { world, ground, crate } = await build()
    const centre = (SIZE * CELL) / 2
    const out: BodyId[] = []
    expect(world.overlapSphere!([centre, 0.5, centre], 12, out)).toBe(2)
    expect([...out].sort()).toEqual([ground, crate].sort())
    world.dispose()
  })

  it('sphereCastAll returns the ground once, nearest first, with the crate in front of it', async () => {
    const { world, ground, crate } = await build()
    const centre = (SIZE * CELL) / 2
    const out: RayHit[] = []
    const count = world.sphereCastAll!([centre - 10, 0.55, centre], [1, 0, 0], 20, 0.5, out)
    expect(count).toBe(2)
    expect(out.map((hit) => hit.body)).toContain(ground)
    expect(out.map((hit) => hit.body)).toContain(crate)
    expect(out[0]!.distance).toBeLessThanOrEqual(out[1]!.distance)
    world.dispose()
  })

  it('`among` leaves the ground out before the narrow phase: the same crate hit, with no call into JavaScript per triangle of the ground', async () => {
    const { world, crate } = await build()
    const centre = (SIZE * CELL) / 2
    const collector = world.castCollector
    const add = collector.AddHit
    let calls = 0
    collector.AddHit = (pointer: number) => {
      calls++
      add(pointer)
    }
    const all: RayHit[] = []
    const only: RayHit[] = []
    // a fat ray along the ground, as the destruction world's broad phase casts one from a blast to a part beside it
    world.sphereCastAll!([centre - 10, 0.35, centre], [1, 0, 0], 20, 0.3, all)
    const everyBody = calls
    calls = 0
    expect(world.sphereCastAll!([centre - 10, 0.35, centre], [1, 0, 0], 20, 0.3, only, { among: new Set([crate]) })).toBe(1)
    const held = calls
    collector.AddHit = add
    report('query-among-calls', { everyBody, held })
    expect(everyBody).toBeGreaterThan(100)
    expect(held).toBeLessThan(10)
    expect(only[0]!.body).toBe(crate)
    expect(only[0]!.distance).toBe(all.find((hit) => hit.body === crate)!.distance)
    const inside: BodyId[] = []
    expect(world.overlapSphere!([centre + 3, 0.5, centre], 1, inside, { among: new Set([crate]) })).toBe(1)
    expect(inside).toEqual([crate])
    expect(() => world.overlapSphere!([centre, 0.5, centre], 1, inside, { among: new Set([crate]), ignore: [crate] })).toThrow()
    world.dispose()
  })

  it('boundsCastAll names every body sphereCastAll meets (the start too), each once, from the broad phase alone', async () => {
    const { world, ground, crate } = await build()
    const centre = (SIZE * CELL) / 2
    let seed = 7
    const random = (): number => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const crates = [crate]
    for (let i = 0; i < 40; i++) {
      const half: [number, number, number] = [0.1 + random() * 0.6, 0.1 + random() * 0.6, 0.1 + random() * 0.6]
      crates.push(world.createBody({ shape: { kind: 'box', half }, motion: 'static', position: [centre - 12 + random() * 24, half[1] + random() * 2, centre - 12 + random() * 24], user: 2 }))
    }
    const hits: RayHit[] = []
    const bodies: BodyId[] = []
    let met = 0
    for (let i = 0; i < 300; i++) {
      const from: [number, number, number] = [centre - 12 + random() * 24, random() * 3, centre - 12 + random() * 24]
      const yaw = random() * Math.PI * 2
      const pitch = (random() - 0.5) * 0.6
      const direction: [number, number, number] = [Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)]
      const length = 0.3 + random() * 15
      world.sphereCastAll!(from, direction, length, 0.25, hits)
      world.boundsCastAll!(from, direction, length, 0.25, bodies)
      expect(new Set(bodies).size).toBe(bodies.length)
      for (const hit of hits) expect(bodies).toContain(hit.body)
      met += hits.length
      // only these bodies: the ground is left out, the crates the cast meets stay
      world.boundsCastAll!(from, direction, length, 0.25, bodies, { among: new Set(crates) })
      expect(bodies).not.toContain(ground)
      for (const hit of hits) if (hit.body !== ground) expect(bodies).toContain(hit.body)
    }
    expect(met).toBeGreaterThan(100)
    // a cast of no length still names what its box starts in
    expect(world.boundsCastAll!([centre + 3, 1, centre], [1, 0, 0], 0, 0.1, bodies, { among: new Set([crate]) })).toBe(1)
    world.dispose()
  })

  it('the heap does not grow over 220 blasts (a result kept per triangle held megabytes after the first) of overlaps and casts on the ground', async () => {
    const { world } = await build()
    const centre = (SIZE * CELL) / 2
    const bodies: BodyId[] = []
    const hits: RayHit[] = []
    const fire = (i: number): void => {
      world.overlapSphere!([centre + (i % 7), 0.5, centre], 12, bodies)
      world.sphereCastAll!([centre - 12, 1.5, centre + (i % 5)], [1, 0, 0], 38, 0.5, hits)
      world.sphereCastAll!([centre, 20, centre], [0, -1, 0], 22, 0.3, hits)
    }
    const before = world.memoryInUse()
    for (let i = 0; i < 20; i++) fire(i)
    for (let i = 0; i < 200; i++) fire(i + 20)
    const after = world.memoryInUse()
    report('query-per-body-heap', { before, after, growth: after - before, total: world.memoryTotal() })
    expect(after - before).toBeLessThan(64 * 1024)
    world.dispose()
  })
})
