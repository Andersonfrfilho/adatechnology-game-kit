import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { CROWD_DEFAULTS, createCrowd, createNavGrid, deathSlideOf } from '@adatechnology/game-crowd'
import type { Crowd, CrowdPack } from '@adatechnology/game-crowd'
import { KIT_WORLD, createPhysicsLoop, createPhysicsServices } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { describe, expect, it } from 'vitest'

import { createCrowdInstances } from '../src'
import type { CrowdInstance } from '../src'
import { bindCorpseBodies } from '../src/bench/corpse-bodies'

/** Who dies running is shown, and put in the engine, where it died: the ledger's `x`, `z` are only where the slide ends. */
const pack = undeadCrowdPack() as unknown as CrowdPack
const SPEED = 4.6
/** How far it goes: on at its speed until it lands, then along the floor. */
const WAY = deathSlideOf(SPEED, CROWD_DEFAULTS.numbers.corpseLandingSeconds, Number.POSITIVE_INFINITY).distance

/** An agent at the origin, running along +z, killed. */
const killRunning = (crowd: Crowd): void => {
  const i = crowd.spawn(0, 0)
  crowd.store.vx[i] = 0
  crowd.store.vz[i] = SPEED
  crowd.kill(i)
}

const newCrowd = (): Crowd => createCrowd({ pack, seed: 3, grid: createNavGrid({ size: 128 }), capacity: 8 })

describe('a body that dies running starts where it died', () => {
  it('in the first frame of the instances, and ends where the ledger says', () => {
    const crowd = newCrowd()
    killRunning(crowd)
    const entry = crowd.corpses.entries[0]!
    expect(entry.data.z).toBeCloseTo(WAY, 6)
    // (far from where it died, or the two places below are one)
    expect(WAY).toBeGreaterThan(2)
    const sizes = Array.from({ length: 20 }, () => ({ s: 1.8, bulk: 1 }))
    const frame = { camera: { x: 0, z: 0 }, viewYaw: 0, target: { x: 0, z: 0, alive: true } }
    const drawnAt = (age: number): number => {
      const drawn: CrowdInstance[] = []
      createCrowdInstances({ eyes: [] }).corpses([{ ...entry, age }], sizes, frame, 900, (_v, _l, i) => drawn.push(i), (i) => drawn.push(i))
      return drawn[0]!.a[1]
    }
    expect(drawnAt(0)).toBeCloseTo(0, 6)
    expect(drawnAt(10)).toBeCloseTo(entry.data.z, 6)
    crowd.dispose()
  })

  it('as a body of the engine, which carries it on at the speed it died with', async () => {
    const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD })
    const loop = createPhysicsLoop(world)
    const services = createPhysicsServices({ loop })
    const crowd = newCrowd()
    const binding = bindCorpseBodies(services, crowd)
    killRunning(crowd)
    const id = crowd.corpses.entries[0]!.id
    const torso = new Float64Array(7)
    expect(binding.bodies.readTorso(id, torso, 0)).toBe(true)
    expect(Math.abs(torso[2]!)).toBeLessThan(0.5)
    const born = torso[2]!
    loop.stepFixed(6)
    binding.bodies.readTorso(id, torso, 0)
    expect(torso[2]! - born).toBeGreaterThan(0.2)
    binding.release()
    services.dispose()
    crowd.dispose()
    world.dispose()
  })
})
