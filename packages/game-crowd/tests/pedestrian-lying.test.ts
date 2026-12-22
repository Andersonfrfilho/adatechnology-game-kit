import { afterEach, describe, expect, it } from 'vitest'

import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { JoltEngine } from '@adatechnology/game-physics-jolt'

import { createPedestrianFlow, depthIn } from '../src'
import type { PedestrianFlow, PedestrianFlowOptions } from '../src'

/**
 * A body down on the street takes the floor it lies on (owner, 2026-12-21: "quando eles caem, pessoas atravessam parte deles"; "a maioria das pessoas deve desviar dela"): the walkers that see it
 * step round the length of it, the ones that do not (a lapse of attention) come up against it, slide along it and now and then trip, and none walks into it. Measured over seeds: the share of the
 * walkers that came near a body down and stepped round it without touching, the share that tripped, and the deepest any walker's capsule went into a body down (cm).
 */
let engine: JoltEngine | null = null
const made: (() => void)[] = []
afterEach(() => {
  for (const dispose of made.splice(0)) dispose()
})

const walk = async (options: Omit<PedestrianFlowOptions, 'physics'>): Promise<{ flow: PedestrianFlow; frame: () => void }> => {
  engine ??= await createJoltEngine()
  const world = engine.createWorld(KIT_WORLD)
  world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
  const loop = createPhysicsLoop(world)
  const flow = createPedestrianFlow({ ...options, physics: { loop } })
  made.push(() => {
    flow.dispose()
    world.dispose()
  })
  return { flow, frame: () => (loop.step(1 / 60), void flow.step(1 / 60)) }
}

/** Throws `downs` walkers near the middle of a street of `count` down at 2 s, holds them there, and watches the others walk for `seconds`. */
const measure = async (seed: number, count = 30, downs = 3, seconds = 24) => {
  const { flow, frame } = await walk({ seed, count, street: { centre: [0, 0], length: 16, width: 5 } })
  for (let f = 0; f < 120; f++) frame()
  const down = [...flow.agents].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, downs).map((agent) => agent.id)
  for (const id of down) expect(flow.strike(id, { away: [1, 0], fell: true })).toBe('fall')
  /** Per walker and body down: the nearest its surface came to the body's (m); and the deepest anyone went in. */
  const nearest = new Map<string, number>()
  let deepest = 0
  let deepestAll = 0
  /** The walkers a body fell onto or against (inside a footprint, or within 3 cm of it, when it went down): not counted until they are 3 cm off every one (the engine and the flow walk them out, maybe against another body down). */
  const under = new Set<number>()
  let first = true
  for (let f = 0; f < seconds * 60; f++) {
    for (const id of down) flow.holdFor(id, 10)
    frame()
    for (const walker of flow.agents) {
      if (!under.has(walker.id) && !first) continue
      const inside = down.some((id) => {
        const footprint = flow.footprintOf(id)
        return footprint !== null && depthIn(footprint, walker.x, walker.z, walker.kind.radius + 0.03) > 0
      })
      if (first && inside) under.add(walker.id)
      else if (!inside) under.delete(walker.id)
    }
    first = false
    for (const id of down) {
      const footprint = flow.footprintOf(id)
      if (!footprint) continue
      for (const walker of flow.agents) {
        if (down.includes(walker.id)) continue
        const depth = depthIn(footprint, walker.x, walker.z, walker.kind.radius)
        deepestAll = Math.max(deepestAll, depth)
        if (under.has(walker.id)) continue
        const key = `${walker.id}:${id}`
        deepest = Math.max(deepest, depth)
        const gap = -depthIn(footprint, walker.x, walker.z, walker.kind.radius + 10) + 10
        nearest.set(key, Math.min(nearest.get(key) ?? Infinity, gap))
      }
    }
  }
  // the walkers that came within 0.6 m of a body down: the ones that kept off it (more than the engine's skin and the touch apart) and the ones that met it
  const near = [...nearest.values()].filter((gap) => gap < 0.6)
  const kept = near.filter((gap) => gap > 0.03).length
  return { near: near.length, kept, trips: flow.stats.trips, deepest, deepestAll, under: under.size }
}

describe('a body down on the street', () => {
  it('is stepped round by most walkers, tripped over by a few, and walked into by none: over six seeds the deepest a walker coming from outside goes into a body down is under 8 cm', { timeout: 240000 }, async () => {
    let near = 0
    let kept = 0
    let trips = 0
    let deepest = 0
    const rows: string[] = []
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const run = await measure(seed)
      near += run.near
      kept += run.kept
      trips += run.trips
      deepest = Math.max(deepest, run.deepest)
      rows.push(`seed ${seed}: ${run.near} near, ${run.kept} kept off, ${run.trips} tripped, deepest ${(run.deepest * 100).toFixed(1)} cm (with the ones it fell onto or against ${(run.deepestAll * 100).toFixed(1)} cm)`)
    }
    console.log(`pedestrian-lying:\n${rows.join('\n')}\nall: ${near} walkers near a body down, ${((kept / near) * 100).toFixed(0)} % stepped round it, ${((trips / near) * 100).toFixed(1)} % tripped, deepest ${(deepest * 100).toFixed(1)} cm`)
    expect(near).toBeGreaterThan(20)
    expect(kept / near).toBeGreaterThan(0.6)
    expect(trips).toBeGreaterThan(0)
    expect(trips / near).toBeLessThan(0.2)
    expect(deepest).toBeLessThan(0.08)
  })

  it('lies where the host says while it is down (`lieAt`), along the way it was thrown otherwise, and takes no floor on its feet', async () => {
    const { flow, frame } = await walk({ seed: 2, count: 2 })
    for (let f = 0; f < 30; f++) frame()
    const agent = flow.agents[0]!
    expect(flow.footprintOf(0)).toBeNull()
    flow.strike(0, { away: [0, 1], fell: true })
    frame()
    const own = flow.footprintOf(0)!
    expect(own.to[1] - own.from[1]).toBeGreaterThan(1.4)
    expect(Math.abs(own.to[0] - own.from[0])).toBeLessThan(1e-6)
    flow.lieAt(0, { from: [agent.x, agent.z], to: [agent.x + 1.5, agent.z], radius: 0.2 })
    expect(flow.footprintOf(0)!.to[0]).toBeCloseTo(agent.x + 1.5, 6)
    for (let f = 0; f < 60 * 12; f++) frame()
    expect(agent.state).not.toBe('fall')
    expect(flow.footprintOf(0)).toBeNull()
  })
})
