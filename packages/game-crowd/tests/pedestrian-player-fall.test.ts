import { afterEach, describe, expect, it } from 'vitest'

import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { JoltEngine } from '@adatechnology/game-physics-jolt'

import { WALKERS, createPedestrianFlow } from '../src'
import type { PedestrianBehaviour, PedestrianFlow, PedestrianFlowOptions } from '../src'

/**
 * The player falls by the walkers' rule (owner, 2026-12-21: "meu personagem correndo e trombando não está caindo, mas os outros sim"). A walker's stumble with a body against it the way it is
 * thrown is a fall in a pressed crowd (`packed`: the push has nowhere to go); the player's was not read by it, so a player pressed in a crowd stumbled through bodies a walker would have fallen
 * against. Staged: the player standing in a pressed crowd with a body against one side, a walker coming at the other.
 */
let engine: JoltEngine | null = null
const made: (() => void)[] = []
afterEach(() => {
  for (const dispose of made.splice(0)) dispose()
})

const walk = async (options: Omit<PedestrianFlowOptions, 'physics'>): Promise<{ flow: PedestrianFlow; frame: () => ReturnType<PedestrianFlow['step']> }> => {
  engine ??= await createJoltEngine()
  const world = engine.createWorld(KIT_WORLD)
  world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
  const loop = createPhysicsLoop(world)
  const flow = createPedestrianFlow({ ...options, physics: { loop } })
  made.push(() => {
    flow.dispose()
    world.dispose()
  })
  return { flow, frame: () => (loop.step(1 / 60), flow.step(1 / 60)) }
}

/** Walker 0 (78 kg) comes at the player from +z at `speed` (distracted: it does not step aside), walker 1 stands 3 cm off the player's other side (-z); with `pressed` the flow is a pressed crowd's (`crowdedGap`). */
const staged = async (pressed: boolean, speed: number) => {
  const behaviour: PedestrianBehaviour = {
    ...WALKERS,
    id: 'staged',
    anticipates: false,
    startOf: (id) => (id === 0 ? [0, 1.6] : [0, -0.56]),
    speedOf: () => speed,
    goalOf: (agent) => (agent.id === 0 ? [0, -10] : [agent.x, agent.z]),
  }
  const { flow, frame } = await walk({ seed: 1, count: 2, behaviour, kinds: [{ id: 'average_m', mass: 78, radius: 0.27, speed: [speed, speed], share: 1 }], numbers: { separationPush: 0, distractedChance: 1, distracted: [100, 100], attentionEvery: [0.01, 0.01], ...(pressed ? { crowdedGap: 0.15 } : {}) } })
  Object.assign(flow.agents[1]!, { cruise: 0, vx: 0, vz: 0 })
  const kinds: string[] = []
  for (let f = 0; f < 120; f++) {
    // the player stands across the way of the one coming (at its side: it does not brace for it), the other body against it the way it is thrown
    flow.setExternal({ x: 0, z: 0, vx: 0, vz: 0, yaw: Math.PI / 2, mass: 72, radius: 0.22, skin: 0.02 })
    for (const bump of frame()) if (bump.b === 'player' && !bump.chain) kinds.push(bump.bump.b.outcome.kind)
  }
  return kinds
}

describe('the player bumped in a crowd', () => {
  it('falls where a walker would: a stumble with a body against it in a pressed crowd is a fall; with room behind it (a loose street) it stumbles', async () => {
    const pressed = await staged(true, 1.6)
    const loose = await staged(false, 1.6)
    console.log(`pedestrian-player-fall: pressed ${pressed.join(',')}; loose ${loose.join(',')}`)
    expect(loose[0]).toBe('stagger')
    expect(pressed[0]).toBe('fall')
  })
})
