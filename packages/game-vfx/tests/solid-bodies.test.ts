import { describe, expect, it } from 'vitest'
import { BODIES_MIN_LIFE, BODIES_MIN_SIZE, Enclosures, createVfx, lehmer, meetsBodies } from '../src'
import type { VfxSolidQuery } from '../src'
import { createPuffPool, spawnPuff, updatePuffs } from '../src/pools/puffs'
import { chunkMeetsBodies } from '../src/pools/chunk-motion'
import { createChunkPool, spawnChunk } from '../src/pools/chunks'

const WIND = { x: 0, z: 0 }

/** A host's solid that answers nothing and writes down whether each step it is asked meets the bodies the host moves about. */
function recorder(): { query: VfxSolidQuery; bodies: boolean[] } {
  const bodies: boolean[] = []
  return { query: (move) => (bodies.push(move.bodies !== false), false), bodies }
}

describe('which particles meet the bodies the host moves about (`ConfineMove.bodies`)', () => {
  it('a particle meets them when it lives long enough and is large enough', () => {
    expect(meetsBodies(BODIES_MIN_LIFE, BODIES_MIN_SIZE)).toBe(true)
    expect(meetsBodies(BODIES_MIN_LIFE * 0.99, 1)).toBe(false)
    expect(meetsBodies(10, BODIES_MIN_SIZE * 0.99)).toBe(false)
  })

  it('a puff of smoke does; the short puff a hot chip leaves behind and a small one do not', () => {
    const pool = createPuffPool(4)
    const smoke = spawnPuff(pool, lehmer(1), { x: 0, y: 1, life: 3, s0: 0.2, s1: 1 })
    const trail = spawnPuff(pool, lehmer(1), { x: 10, y: 1, life: 0.4, s0: 0.04, s1: 0.2 })
    const small = spawnPuff(pool, lehmer(1), { x: 20, y: 1, life: 3, s0: 0.02, s1: 0.05 })
    expect([smoke.bodies, trail.bodies, small.bodies]).toEqual([true, false, false])
    const air = new Enclosures()
    // every step of a puff (its move and the looks for walls of its cut) from where it is, the puffs 10 m apart
    const seen = new Map<number, Set<boolean>>()
    air.solid('host', (move) => {
      const at = Math.round(move.x0 / 10) * 10
      seen.set(at, (seen.get(at) ?? new Set<boolean>()).add(move.bodies !== false))
      return false
    })
    updatePuffs(pool, 1 / 60, WIND, air)
    expect([...seen.entries()].map(([at, met]) => [at, [...met]])).toEqual([[0, [true]], [10, [false]], [20, [false]]])
  })

  it('a chunk does by its size: a thin chip does not', () => {
    const pool = createChunkPool(2, lehmer(1))
    expect(chunkMeetsBodies(spawnChunk(pool, lehmer(1), { sx: 0.2, sy: 0.05, sz: 0.1 }))).toBe(true)
    expect(chunkMeetsBodies(spawnChunk(pool, lehmer(1), { sx: 0.03, sy: 0.01, sz: 0.02 }))).toBe(false)
  })

  it('a sprite of smoke does; the tongues of a fire and ash do not', () => {
    const steps = (kind: string): boolean[] => {
      const world = createVfx({ seed: 3, profile: 'high' })
      const { query, bodies } = recorder()
      world.solid('host', query)
      for (let i = 0; i < 20; i++) world.spawn(kind, [i * 0.1, 0.5, 0], [0, 0.5, 0])
      for (let frame = 0; frame < 10; frame++) world.update(1 / 60)
      return bodies
    }
    const smoke = steps('smoke')
    expect(smoke.length).toBeGreaterThan(0)
    expect(smoke.every(Boolean)).toBe(true)
    for (const kind of ['fire', 'ash']) {
      const met = steps(kind)
      expect(met.length, kind).toBeGreaterThan(0)
      expect(met.some(Boolean), kind).toBe(false)
    }
  })

  it('a fire asks both: its smoke meets the bodies, its tongues do not', () => {
    const world = createVfx({ seed: 9, profile: 'high' })
    const { query, bodies } = recorder()
    world.solid('host', query)
    world.fire({ point: [0, 0, 0], radius: 1, height: 1.2, life: 4 })
    for (let frame = 0; frame < 120; frame++) world.update(1 / 60)
    expect(bodies.some(Boolean)).toBe(true)
    expect(bodies.some((meets) => !meets)).toBe(true)
  })
})
