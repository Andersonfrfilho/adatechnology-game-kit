import { afterEach } from 'vitest'

import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { JoltEngine } from '@adatechnology/game-physics-jolt'

import { createPedestrianFlow } from '../src'
import type { PedestrianBump, PedestrianFlow, PedestrianFlowOptions } from '../src'

/** A flow on a bare floor of the kit's world (as `pedestrians.test.ts`): `frame(dt)` steps the host's loop and answers the bumps of that frame. */
export type Walked = { readonly flow: PedestrianFlow; readonly world: PhysicsWorld; frame(dt: number): readonly PedestrianBump[]; release(): void }

let engine: JoltEngine | null = null
const made: (() => void)[] = []
afterEach(() => {
  for (const dispose of made.splice(0)) dispose()
})

export const walk = async (options: Omit<PedestrianFlowOptions, 'physics'>): Promise<Walked> => {
  engine ??= await createJoltEngine()
  const world = engine.createWorld(KIT_WORLD)
  world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
  const loop = createPhysicsLoop(world)
  const flow = createPedestrianFlow({ ...options, physics: { loop } })
  let released = false
  const release = (): void => {
    if (released) return
    released = true
    flow.dispose()
    world.dispose()
  }
  made.push(release)
  return {
    release,
    flow,
    world,
    frame: (dt) => {
      loop.step(dt)
      return flow.step(dt)
    },
  }
}

/**
 * Puts the bodies at `places` ([id, x, z]) by the flow's own way (`moveBy`: they walk there in the engine), then makes them fresh walkers: no reaction, none distracted, and the counts of the way there
 * forgotten (the way may have touched). Returns when they stand within 3 cm of their places (at most 12 s).
 */
export const place = (walked: Walked, places: readonly (readonly [number, number, number])[]): void => {
  const { flow } = walked
  for (let t = 0; t < 12; t += 1 / 60) {
    let arrived = true
    for (const [id, x, z] of places) {
      const agent = flow.agents[id]!
      const dx = x - agent.x
      const dz = z - agent.z
      if (Math.hypot(dx, dz) > 0.03) {
        arrived = false
        flow.moveBy(id, dx, dz)
      }
    }
    if (arrived) break
    walked.frame(1 / 60)
  }
  for (const agent of flow.agents) {
    Object.assign(agent, { state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: 1000, nextRoll: 1000, shift: [0, 0], pending: null, after: null })
  }
  const stats = flow.stats as { -readonly [K in keyof PedestrianFlow['stats']]: number }
  for (const key of Object.keys(stats) as (keyof typeof stats)[]) stats[key] = 0
}
