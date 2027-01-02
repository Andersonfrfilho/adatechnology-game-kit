import { describe, expect, it } from 'vitest'

import type { DestructionWorld, Hit } from '@adatechnology/game-destruction'
import { createPhysicsLoop } from '@adatechnology/game-physics'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'

import { createEngineImpacts } from '../src/engine-impacts'
import { EngineStatics } from '../src/engine-statics'
import type { StaticSolid } from '../src/engine-statics'
import { physicsOption } from './setup-physics'

const MATERIAL = { frictionStatic: 0.6, frictionDynamic: 0.5, restitution: 0, rolling: 0, rollingDamping: 0 }

/** A row of `n` wall panels 1 m wide along x, 3 m high, every third one drawn as triangles in world space (the rest boxes), keyed `wall_<i>:0`. */
const row = (n: number, skip: ReadonlySet<number> = new Set()): StaticSolid[] => {
  const out: StaticSolid[] = []
  for (let i = 0; i < n; i++) {
    if (skip.has(i)) continue
    const x = i + 0.5
    if (i % 3 === 0) {
      // a panel of two triangles facing -z, at z = 0
      const vertices = new Float32Array([x - 0.45, 0, 0, x + 0.45, 0, 0, x + 0.45, 3, 0, x - 0.45, 3, 0])
      out.push({ center: [x, 1.5, 0], half: [0.45, 1.5, 0.01], rotation: [0, 0, 0, 1], key: `wall_${i}:0`, mesh: { vertices, indices: new Uint32Array([0, 2, 1, 0, 3, 2]) } })
    } else out.push({ center: [x, 1.5, 0], half: [0.45, 1.5, 0.1], rotation: [0, 0, 0, 1], key: `wall_${i}:0` })
  }
  return out
}

/** What a ray along +z at x meets: the part, through the body and its child's tag. */
const partHit = (world: PhysicsWorld, statics: EngineStatics, x: number): string | null => {
  const hit = world.rayFirst([x, 1.5, -2], [0, 0, 1], 4, { layers: ['static'] })
  return hit ? (statics.partAt(hit.body, hit.tag) ?? '?') : null
}

describe("an object of many parts holds them in a few compounds, not a body each (the district's houses were 6,792 of 8,192 bodies)", () => {
  it('300 parts are 3 bodies (128 children each at most), every part still met where it is drawn and named by the ray', async () => {
    const world = (await createJoltEngine()).createWorld({ fixedStep: 1 / 120 })
    const statics = new EngineStatics(world, MATERIAL)
    // the meshes fill in over a few updates (the triangle budget): the children of a later update join the compound with room
    for (let i = 0; i < 4; i++) statics.lay(new Map([['house', row(300)]]))
    expect(statics.covers('house')).toBe(true)
    expect(statics.bodiesOf('house')).toBe(3)
    expect(world.bodyCount).toBe(3)
    for (const i of [0, 1, 2, 3, 127, 128, 200, 299]) expect(partHit(world, statics, i + 0.5)).toBe(`wall_${i}`)
    world.dispose()
  })

  it('a part that goes is no longer met, and the others still are and still hold up what lies on them', async () => {
    const world = (await createJoltEngine()).createWorld({ fixedStep: 1 / 120, sleepAfter: 0.5, sleepSpeed: 0.08 })
    const statics = new EngineStatics(world, MATERIAL)
    statics.lay(new Map([['house', row(40)]]))
    const bodies = world.bodyCount
    statics.lay(new Map([['house', row(40, new Set([10]))]]))
    expect(world.bodyCount).toBe(bodies)
    expect(partHit(world, statics, 10.5)).toBeNull()
    expect(partHit(world, statics, 9.5)).toBe('wall_9')
    expect(partHit(world, statics, 11.5)).toBe('wall_11')
    // a box dropped onto the top of panel 11 (a box panel, 20 cm thick) rests on it
    const box = world.createBody({ shape: { kind: 'box', half: [0.05, 0.05, 0.05] }, motion: 'dynamic', mass: 1, position: [11.5, 3.5, 0], user: 1 })
    for (let i = 0; i < 120; i++) world.step(1 / 120)
    const pose = new Float64Array(7)
    world.readPose(box, pose, 0)
    expect(pose[1]).toBeCloseTo(3.05, 1)
    world.dispose()
  })

  it('a part that changes leaves its compound for a body of its own and is met as it is now; the rest stay in the compound', async () => {
    const world = (await createJoltEngine()).createWorld({ fixedStep: 1 / 120 })
    const statics = new EngineStatics(world, MATERIAL)
    statics.lay(new Map([['house', row(40)]]))
    expect(statics.bodiesOf('house')).toBe(1)
    // panel 5 cracked: thinner, 30 cm further back
    const changed = row(40).map((s) => (s.key === 'wall_5:0' ? { ...s, center: [5.5, 1.5, 0.3] as [number, number, number], half: [0.45, 1.5, 0.05] as [number, number, number] } : s))
    statics.lay(new Map([['house', changed]]))
    expect(statics.bodiesOf('house')).toBe(2)
    const hit = world.rayFirst([5.5, 1.5, -2], [0, 0, 1], 4, { layers: ['static'] })
    expect(hit?.distance).toBeCloseTo(2.25, 2)
    expect(statics.partOf.get(hit!.body)).toBe('wall_5')
    expect(statics.isCompound(hit!.body)).toBe(false)
    expect(partHit(world, statics, 4.5)).toBe('wall_4')
    world.dispose()
  })

  it('a piece made inside two panels takes those two out of the compound (it passes through them, not through the whole house)', async () => {
    const world = (await createJoltEngine()).createWorld({ fixedStep: 1 / 120 })
    const statics = new EngineStatics(world, MATERIAL)
    statics.lay(new Map([['house', row(40)]]))
    const [compound] = [...statics.ids]
    const isolated = statics.isolate(compound!, [6.8, 1, -0.2], [7.9, 2, 0.2])
    expect(isolated).toHaveLength(2)
    expect(isolated.map((id) => statics.partOf.get(id)).sort()).toEqual(['wall_6', 'wall_7'])
    expect(statics.isCompound(compound!)).toBe(true)
    expect(partHit(world, statics, 7.5)).toBe('wall_7')
    expect(partHit(world, statics, 8.5)).toBe('wall_8')
    expect(statics.bodiesOfPart('house', 'wall_20')).toHaveLength(1)
    expect(statics.bodiesOf('house')).toBe(4)
    world.dispose()
  })

  it("a crate thrown into a panel of the compound hits that panel, and two crates on two panels in one frame hit both", () => {
    const loop = createPhysicsLoop(physicsOption() as PhysicsWorld)
    const statics = new EngineStatics(loop.world, MATERIAL)
    statics.lay(new Map([['house', row(40)]]))
    const calls: Array<{ part: string; hit: Hit }> = []
    const destruction = { part: () => ({}), hitPart: (_object: string, part: string, hit: Hit) => calls.push({ part, hit }) } as unknown as DestructionWorld
    const stop = createEngineImpacts(loop, statics, destruction, { minImpulse: 5 })
    for (const x of [4.5, 13.5]) loop.world.createBody({ shape: { kind: 'box', half: [0.2, 0.2, 0.2] }, motion: 'dynamic', mass: 20, position: [x, 1.5, -3], linearVelocity: [0, 0, 12], layer: 'debris', continuous: true, user: 1 })
    for (let frame = 0; frame < 60 && calls.length < 2; frame++) loop.step(1 / 60)
    expect(new Set(calls.map((c) => c.part))).toEqual(new Set(['wall_4', 'wall_13']))
    stop()
  })
})
