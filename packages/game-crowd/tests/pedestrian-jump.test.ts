import { describe, expect, it } from 'vitest'

import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'

import { STREET_KINDS, createImpactTracker, createPedestrianFlow, pressedCrowd } from '../src'

/**
 * Jumping into a pressed crowd does not go through it (owner, 2026-12-22: "quando eu pulei na multidão espremida eu atravessei os personagens"): a walker's capsule became a ball half a metre high in
 * the frame its fall began, the body still upright, and a jump of 0.81 m went over it and through the drawn body. What bars the way comes down with the body (`PedestrianFlow.heightOf`).
 */
const CASES = [
  ['walks', 1.6, false],
  ['runs', 5, false],
  ['jumps, walking', 1.6, true],
  ['jumps, running', 5, true],
] as const
/** The speed of the room's jump (m/s: 0.81 m high). */
const JUMP = 3.99
/** Two bodies this near (m, axis to axis) are one inside the other (their radii add up to over 0.5). */
const INSIDE = 0.35

describe('a pressed crowd', () => {
  it.each(CASES)('lets nobody through a body that is not down yet: the player %s into it', { timeout: 60_000 }, async (name, speed, jumps) => {
    const world = (await createJoltEngine()).createWorld(KIT_WORLD)
    world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
    const loop = createPhysicsLoop(world)
    const { behaviour, numbers } = pressedCrowd({})
    const flow = createPedestrianFlow({ seed: 1, count: 36, kinds: STREET_KINDS, behaviour, numbers, physics: { loop } })
    const me = world.createCharacter({ position: [0.1, 0, -3.2], radius: 0.3, halfHeight: 0.6, mass: 75, strength: 400, stepHeight: 0.4, shadow: 'agent' })
    const at = new Float64Array(3)
    loop.add({ beforeStep: (h: number) => world.moveCharacter(me, 0, speed, h) }, 'actors')
    const track = createImpactTracker()
    let jumped = 0
    let over = 0
    let upright = 0
    let lying = 0
    for (let f = 0; f < 180; f++) {
      if (jumps && world.characterSupported(me) && at[2]! > -2 && jumped < 5) {
        world.pushCharacter(me, [0, 75 * JUMP, 0])
        jumped++
      }
      loop.step(1 / 60)
      world.readCharacter(me, at, 0)
      track.step(at[0]!, at[2]!, 1 / 60)
      flow.setExternal({ x: at[0]!, z: at[2]!, vx: track.velocity[0], vz: track.velocity[1], yaw: 0, mass: 75, radius: 0.3, skin: 0.034, impact: track.impact })
      flow.step()
      for (const agent of flow.agents) {
        if (Math.hypot(agent.x - at[0]!, agent.z - at[2]!) >= INSIDE) continue
        over++
        const height = flow.heightOf(agent.id)
        // its feet lower than the top of the body: inside it, not on it (a hand of margin: the box is made again every 10 cm)
        if (at[1]! > height - 0.12) continue
        if (height > 0.5) upright++
        else lying++
      }
    }
    console.log(`pedestrian-jump: ${name}: ${over} frames over or in a body, ${upright} inside one not down yet, ${lying} inside one lying; ${flow.stats.falls} falls, ${jumped} jumps`)
    flow.dispose()
    world.dispose()
    expect(jumped > 0).toBe(jumps)
    expect(upright).toBe(0)
    expect(lying).toBe(0)
  })
})
