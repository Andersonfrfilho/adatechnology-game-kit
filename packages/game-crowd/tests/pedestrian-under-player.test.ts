import { describe, expect, it } from 'vitest'

import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import type { CharacterId } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'

import { STREET_KINDS, createImpactTracker, createPedestrianFlow, nearestOnFootprint, pressedCrowd } from '../src'
import { FALL_SECONDS } from '../src/behaviours/lying'

/**
 * The player thrown down over a body down is not lifted as that one gets up: the box of it grew to 1.7 m with the player lying on it, who stayed there for seconds, sometimes for good. It slides off to
 * the floor beside, and no walker is lifted by another's box either. The player jumps into a pressed crowd and lies where its first bump throws it down.
 */
const JUMP = 3.99
const CASES = [
  [2, 1.6, 1 / 60],
  [2, 5, 1 / 60],
  [3, 1.6, 1 / 60],
  [3, 5, 1 / 60],
  [2, 1.6, 0.05],
  [2, 5, 0.05],
  [3, 1.6, 0.05],
  [3, 5, 0.05],
] as const
/** Seconds after the bump in which the player is still in the air or landing on bodies that are still falling. */
const LANDING = 1
/** Feet under this (m) are off the body (0.36 m thick) it lay on: on the floor, or between two bodies a finger off it. */
const OFF = 0.15

describe('the player down over a body that gets up', () => {
  it.each(CASES)('slides off it to the floor, and nobody is lifted: seed %i, %f m/s, frames of %f s', { timeout: 60_000 }, async (seed, speed, frame) => {
    const world = (await createJoltEngine()).createWorld(KIT_WORLD)
    world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
    const walkers: CharacterId[] = []
    const createCharacter = world.createCharacter.bind(world)
    world.createCharacter = (desc) => {
      const id = createCharacter(desc)
      walkers.push(id)
      return id
    }
    const loop = createPhysicsLoop(world)
    const { behaviour, numbers } = pressedCrowd({})
    const flow = createPedestrianFlow({ seed, count: 36, kinds: STREET_KINDS, behaviour, numbers, physics: { loop } })
    const me = createCharacter({ position: [0.1, 0, -3.2], radius: 0.3, halfHeight: 0.6, mass: 75, strength: 400, stepHeight: 0.4, shadow: 'agent' })
    const at = new Float64Array(3)
    const feet = new Float64Array(3)
    let down = -1
    loop.add({ beforeStep: (h: number) => world.moveCharacter(me, 0, down >= 0 ? 0 : speed, h) }, 'actors')
    const track = createImpactTracker()
    /** The highest (m) it rested on something once down: over the floor, it was on a body. */
    let rested = 0
    let highest = 0
    let offAt = 0
    let inside = 0
    let walkerHighest = 0
    for (let f = 0; f * frame < 9; f++) {
      if (down < 0 && world.characterSupported(me) && at[2]! > -2) world.pushCharacter(me, [0, 75 * JUMP, 0])
      loop.step(frame)
      world.readCharacter(me, at, 0)
      track.step(at[0]!, at[2]!, frame)
      flow.setExternal({ x: at[0]!, z: at[2]!, vx: track.velocity[0], vz: track.velocity[1], yaw: 0, mass: 75, radius: 0.3, skin: 0.034, impact: track.impact })
      const bumps = flow.step()
      if (down < 0 && bumps.some((bump) => bump.b === 'player') && world.setCharacterShape(me, { radius: 0.2, halfHeight: 0.1 })) down = f
      for (const walker of walkers) {
        world.readCharacter(walker, feet, 0)
        walkerHighest = Math.max(walkerHighest, feet[1]!)
      }
      const since = (f - down) * frame
      if (down >= 0 && world.characterSupported(me)) rested = Math.max(rested, at[1]!)
      if (down < 0 || since < LANDING) continue
      highest = Math.max(highest, at[1]!)
      if (at[1]! > OFF) offAt = since
      for (const agent of flow.agents) {
        // a walker that falls on the player this moment takes its whole floor at once here (no host draws it): it pushes the player out as it comes down
        if (agent.state === 'fall' && agent.held < FALL_SECONDS) continue
        const footprint = flow.footprintOf(agent.id)
        const off = footprint ? nearestOnFootprint(footprint, at[0]!, at[2]!).d : Math.hypot(agent.x - at[0]!, agent.z - at[2]!)
        if (off < 0.25 && at[1]! < flow.heightOf(agent.id) - 0.12) inside++
      }
    }
    const still = flow.agents.filter((agent) => agent.state === 'fall' && agent.held > 6).length
    console.log(`pedestrian-under-player: seed ${seed}, ${speed} m/s, ${frame.toFixed(3)} s: rested at ${rested.toFixed(2)} m, at most ${highest.toFixed(2)} m, on the floor after ${offAt.toFixed(1)} s, ${inside} frames inside a body, walkers at most ${walkerHighest.toFixed(2)} m, ${still} still down`)
    flow.dispose()
    world.dispose()
    expect(down).toBeGreaterThanOrEqual(0)
    // it did fall over someone: the case is the one it is about
    expect(rested).toBeGreaterThan(0.2)
    expect(highest).toBeLessThan(0.6)
    expect(offAt).toBeLessThan(4)
    expect(inside).toBe(0)
    expect(walkerHighest).toBeLessThan(1)
    expect(still).toBe(0)
  })
})
