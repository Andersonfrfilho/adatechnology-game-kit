import { describe, expect, it } from 'vitest'

import type { Material } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { JoltWorld } from '@adatechnology/game-physics-jolt'

import { createEngineRayBroadPhase } from '../src/engine-rays'
import { EngineStatics } from '../src/engine-statics'
import type { StaticSolid } from '../src/engine-statics'

const SIZE = 129
const CELL = 0.25
const MATERIAL: Material = { frictionStatic: 0.6, frictionDynamic: 0.5, restitution: 0 }

/**
 * The broad phase casts a fat ray for every ray of the destruction world; the ground is a fixed body too, which names no object. A ray along it (a gas bottle's fireball to
 * the parts beside it) was one call into JavaScript per triangle of the ground it touched: 30 to 60 ms in the frame the P13 blows in the test room. The cast asks only the
 * bodies the statics hold, and names the same objects.
 */
describe('the engine broad phase leaves the ground out of its fat ray', () => {
  it('a ray along the ground meets the house beside it with no shape tested: no call per triangle of the ground', async () => {
    const world = (await createJoltEngine()).createWorld({ maxBodies: 256 }) as JoltWorld
    const heights = new Float32Array(SIZE * SIZE)
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) heights[z * SIZE + x] = 0.1 * Math.sin(x * 0.7) * Math.cos(z * 0.5)
    world.createBody({ shape: { kind: 'heightfield', origin: [0, 0, 0], cell: CELL, size: SIZE, heights }, motion: 'static', position: [0, 0, 0], user: 0 })
    const statics = new EngineStatics(world, MATERIAL)
    const wall: StaticSolid = { center: [26, 0.6, 16], half: [0.1, 0.6, 1], rotation: [0, 0, 0, 1] }
    statics.lay(new Map([['house', [wall]]]))
    const broad = createEngineRayBroadPhase(world, statics)
    const collector = world.castCollector
    const add = collector.AddHit
    let calls = 0
    collector.AddHit = (pointer: number) => {
      calls++
      add(pointer)
    }
    try {
      expect(broad.begin([6, 0.2, 16], [1, 0, 0], 30)).toBe(true)
    } finally {
      collector.AddHit = add
    }
    expect(broad.candidates!.met()).toEqual(['house'])
    expect(broad.mayMeet('house')).toBe(true)
    // no narrow phase at all: the ground under the 20 m the ray runs along it was more than a hundred calls
    expect(calls).toBe(0)
    world.dispose()
  })
})
