import { afterEach, describe, expect, it } from 'vitest'

import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { JoltEngine } from '@adatechnology/game-physics-jolt'

import { WALKERS, createPedestrianFlow, depthIn } from '../src'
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
  // the complaints at a body down: a trip over it or a bump with it on the ground is no one's doing
  let atDown = 0
  let downIds: number[] = []
  const { flow, frame } = await walk({ seed, count, street: { centre: [0, 0], length: 16, width: 5 }, onComplaint: (complaint) => void (typeof complaint.with === 'number' && downIds.includes(complaint.with) && atDown++) })
  for (let f = 0; f < 120; f++) frame()
  const down = [...flow.agents].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, downs).map((agent) => agent.id)
  for (const id of down) expect(flow.strike(id, { away: [1, 0], fell: true })).toBe('fall')
  downIds = down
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
  return { near: near.length, kept, trips: flow.stats.trips, deepest, deepestAll, under: under.size, atDown }
}

describe('a body down on the street', () => {
  it('is stepped round by most walkers, tripped over by a few, and walked into by none: over six seeds the deepest a walker coming from outside goes into a body down is under 8 cm', { timeout: 240000 }, async () => {
    let near = 0
    let kept = 0
    let trips = 0
    let deepest = 0
    let atDown = 0
    const rows: string[] = []
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const run = await measure(seed)
      near += run.near
      kept += run.kept
      trips += run.trips
      deepest = Math.max(deepest, run.deepest)
      atDown += run.atDown
      rows.push(`seed ${seed}: ${run.near} near, ${run.kept} kept off, ${run.trips} tripped, deepest ${(run.deepest * 100).toFixed(1)} cm (with the ones it fell onto or against ${(run.deepestAll * 100).toFixed(1)} cm)`)
    }
    console.log(`pedestrian-lying:\n${rows.join('\n')}\nall: ${near} walkers near a body down, ${((kept / near) * 100).toFixed(0)} % stepped round it, ${((trips / near) * 100).toFixed(1)} % tripped, deepest ${(deepest * 100).toFixed(1)} cm`)
    expect(near).toBeGreaterThan(20)
    expect(kept / near).toBeGreaterThan(0.6)
    expect(trips).toBeGreaterThan(0)
    expect(trips / near).toBeLessThan(0.2)
    // no one complains at a body down (tripped over or bumped)
    expect(atDown).toBe(0)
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
    // kept on the flow's centimetre grid (`lieAt`: a place read off the drawing between frames is the same for the fixed steps): within half a cell
    expect(Math.abs(flow.footprintOf(0)!.to[0] - (agent.x + 1.5))).toBeLessThanOrEqual(0.005 + 1e-9)
    for (let f = 0; f < 60 * 12; f++) frame()
    expect(agent.state).not.toBe('fall')
    expect(flow.footprintOf(0)).toBeNull()
  })

  it('keeps its floor for as long as the host says its fall lasts (`holdFor`), and only then stops and complains, for as long as the stop lasts, looking at the one who threw it', async () => {
    const { flow, frame } = await walk({ seed: 2, count: 12 })
    for (let f = 0; f < 30; f++) frame()
    // the first body whose blow makes it stop and complain after
    const id = flow.agents.find((agent) => flow.strike(agent.id, { away: [1, 0], fell: true }) === 'fall' && agent.pending?.kind === 'stop')?.id
    expect(id).toBeDefined()
    const agent = flow.agents[id!]!
    flow.setExternal({ x: agent.x - 1.5, z: agent.z, vx: 0, vz: 0, yaw: 0, mass: 75, radius: 0.3 })
    const stop = agent.pending!.seconds
    flow.holdFor(id!, 9)
    for (let f = 0; f < 60 * 8.9; f++) {
      frame()
      expect(flow.footprintOf(id!), `${(f / 60).toFixed(2)} s`).not.toBeNull()
    }
    // on its feet: the host moves it where it rose and ends the fall
    flow.moveBy(id!, 0.1, 0)
    flow.holdFor(id!, 0)
    expect(flow.footprintOf(id!)).toBeNull()
    let stared = 0
    for (let f = 0; f < 60 * 12; f++) {
      frame()
      if (agent.state !== 'staring') {
        if (stared > 0) break
        continue
      }
      if (stared++ === 0) expect(agent.lookAt).toBe('player')
    }
    expect(Math.abs(stared / 60 - stop)).toBeLessThan(0.1)
  })

  it('is as long in the engine as it is drawn: its box is made again as the footprint the host gives grows, one at a time, and taken away on its feet', async () => {
    engine ??= await createJoltEngine()
    const world = engine.createWorld(KIT_WORLD)
    world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
    const live = new Map<number, number>()
    let boxes = 0
    const createBody = world.createBody.bind(world)
    const removeBody = world.removeBody.bind(world)
    world.createBody = (desc) => {
      const body = createBody(desc)
      if (desc.motion === 'kinematic' && desc.shape.kind === 'box') {
        boxes++
        live.set(body, desc.shape.half[2] * 2)
      }
      return body
    }
    world.removeBody = (body) => {
      live.delete(body)
      removeBody(body)
    }
    const loop = createPhysicsLoop(world)
    const flow = createPedestrianFlow({ seed: 2, count: 1, physics: { loop } })
    made.push(() => {
      flow.dispose()
      world.dispose()
    })
    const frame = (): void => {
      loop.step(1 / 60)
      flow.step()
    }
    for (let f = 0; f < 30; f++) frame()
    const agent = flow.agents[0]!
    expect(flow.strike(0, { away: [0, 1], fell: true })).toBe('fall')
    flow.holdFor(0, 5)
    // standing, it is a point; in 0.6 s it lies 1.5 m long
    for (let f = 0; f < 90; f++) {
      const length = 0.05 + 1.45 * Math.min(1, f / 36)
      flow.lieAt(0, { from: [agent.x, agent.z], to: [agent.x, agent.z + length], radius: 0.18 })
      frame()
      expect(live.size).toBeLessThanOrEqual(1)
    }
    expect([...live.values()][0]).toBeGreaterThan(1.5 + 0.36 - 0.12)
    expect(boxes).toBeLessThan(20)
    // drawn on its feet instead (`'standing'`): no floor and no box
    flow.lieAt(0, 'standing')
    frame()
    expect(flow.footprintOf(0)).toBeNull()
    expect(live.size).toBe(0)
  })

  it('climbs a kerb with the floor taken (its step lowered to 0.25 m so a body down is a wall): over a 0.20 m step it walks on, against a 0.36 m one (a body lying) it stops', async () => {
    // `stepHeight` is every walker's capsule's (the engine has one per capsule, not per thing met): 0.25 m keeps the street's kerb (game-urban's `kerbHeight` 0.12 m) and a stair's riser (0.18 m)
    // climbable and a body down (0.36 m thick) a wall; something between 0.25 and 0.4 m the engine's own step would climb is a wall to a walker now, and no piece of the street is that high
    const crossed = async (height: number): Promise<number> => {
      engine ??= await createJoltEngine()
      const world = engine.createWorld(KIT_WORLD)
      world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
      // a raised strip across the street from x 1 to 9, `height` high
      world.createBody({ shape: { kind: 'box', half: [4, height / 2, 5] }, motion: 'static', position: [5, height / 2, 0], user: -1 })
      const loop = createPhysicsLoop(world)
      const flow = createPedestrianFlow({ seed: 1, count: 1, physics: { loop }, street: { centre: [0, 0], length: 20, width: 4 }, behaviour: { ...WALKERS, id: 'kerb', anticipates: false, startOf: () => [-2, 0], speedOf: () => 1.3, goalOf: () => [8, 0] } })
      try {
        for (let f = 0; f < 60 * 6; f++) {
          loop.step(1 / 60)
          flow.step(1 / 60)
        }
        return flow.agents[0]!.x
      } finally {
        flow.dispose()
        world.dispose()
      }
    }
    const kerb = await crossed(0.2)
    const wall = await crossed(0.36)
    console.log(`pedestrian-lying: after 6 s a walker from x -2 is at ${kerb.toFixed(2)} over a 0.20 m step, ${wall.toFixed(2)} against a 0.36 m one`)
    expect(kerb).toBeGreaterThan(2)
    expect(wall).toBeLessThan(1)
  }, 60_000)
})
