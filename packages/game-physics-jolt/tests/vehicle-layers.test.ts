import { describe, expect, it } from 'vitest'

import { FIXED_LAYERS, KIT_WORLD, LAYERS, LAYER_PAIRS, SPECK_SIDE, SPECK_SLEEP, debrisLayerOf } from '@adatechnology/game-physics'
import type { BodyId, Layer } from '@adatechnology/game-physics'

import { createJoltEngine } from '../src/index'
import type { JoltWorld } from '../src/index'
import { ground } from './scenes'

const BOX = { kind: 'box', half: [0.5, 0.5, 0.5] } as const
const CHIP = { kind: 'box', half: [0.02, 0.01, 0.015] } as const
const ALL: readonly Layer[] = LAYERS
const meets = (a: Layer, b: Layer): boolean => LAYER_PAIRS.some(([x, y]) => (x === a && y === b) || (x === b && y === a))

describe("a vehicle's two shapes on the engine's layers", () => {
  it('a hull meets no stand-in that moves with a vehicle, no fixed piece of a parked car and no debris; the stand-in of a parked car meets a hull', () => {
    for (const other of ALL) expect(meets('vehicle', other), other).toBe(['static', 'prop', 'character', 'vehicle', 'sensor', 'corpse', 'vehicleStandIn'].includes(other))
    expect(ALL.filter((other) => meets('vehicleProxy', other))).toEqual(['debris'])
    expect(ALL.filter((other) => meets('vehicleStandIn', other))).toEqual(['debris', 'vehicle', 'rubble'])
  })

  it("a parked car's fixed piece holds people, props and corpses, and a speck meets only the fixed world and rubble", () => {
    expect(ALL.filter((other) => meets('vehiclePiece', other))).toEqual(['prop', 'character', 'corpse'])
    expect(ALL.filter((other) => meets('speck', other))).toEqual(['static', 'rubble'])
    expect(FIXED_LAYERS).toEqual(['static', 'vehicleStandIn', 'vehiclePiece'])
    expect(debrisLayerOf([SPECK_SIDE / 2 - 0.001, 0.01, 0.01])).toBe('speck')
    expect(debrisLayerOf([SPECK_SIDE / 2, 0.01, 0.01])).toBe('debris')
  })

  it('a query and a ray read the drawn shape: they pass through the stand-in boxes and stop on a drawn piece', async () => {
    const world = (await createJoltEngine()).createWorld(KIT_WORLD)
    world.createBody({ shape: BOX, motion: 'kinematic', position: [0, 0, 0], layer: 'vehicleProxy', user: 1 })
    world.createBody({ shape: BOX, motion: 'static', position: [0, 0, 3], layer: 'vehicleStandIn', user: 2 })
    world.createBody({ shape: BOX, motion: 'static', position: [0, 0, 6], layer: 'vehiclePiece', user: 3 })
    const hit = world.rayFirst([0, 0, -5], [0, 0, 1], 20)
    expect(hit?.user).toBe(3)
    const found: BodyId[] = []
    expect(world.overlapShape(BOX, [0, 0, 0], [0, 0, 0, 1], found)).toBe(0)
    expect(world.overlapShape(BOX, [0, 0, 0], [0, 0, 0, 1], found, { layers: ['vehicleProxy'] })).toBe(1)
    world.dispose()
  })

  it('a speck falls through a car and lies on the floor, and sleeps sooner than the world would have it', async () => {
    const world = (await createJoltEngine()).createWorld(KIT_WORLD)
    ground(world)
    world.createBody({ shape: BOX, motion: 'dynamic', mass: 1200, position: [3, 0.5, 0], layer: 'vehicle', user: 1 })
    world.createBody({ shape: BOX, motion: 'kinematic', position: [3, 0.5, 0], layer: 'vehicleProxy', user: 2 })
    const speck = world.createBody({ shape: CHIP, motion: 'dynamic', mass: 0.01, position: [3, 2, 0], layer: 'speck', sleep: SPECK_SLEEP, user: 3 })
    const chip = world.createBody({ shape: CHIP, motion: 'dynamic', mass: 0.01, position: [-3, 2, 0], layer: 'debris', user: 4 })
    const pose = new Float64Array(7)
    let speckSlept = -1
    let chipSlept = -1
    for (let i = 0; i < 240; i++) {
      world.step(1 / 60)
      if (speckSlept < 0 && world.isSleeping(speck)) speckSlept = i
      if (chipSlept < 0 && world.isSleeping(chip)) chipSlept = i
    }
    world.readPose(speck, pose, 0)
    expect(pose[1]).toBeLessThan(0.05)
    // it lands within the first second and lies still `SPECK_SLEEP.after` later, well before the world's own rule would have it
    expect(speckSlept).toBeGreaterThan(0)
    expect(speckSlept).toBeLessThanOrEqual(60 + Math.ceil(SPECK_SLEEP.after * 60))
    expect(chipSlept < 0 || speckSlept < chipSlept).toBe(true)
    world.dispose()
  })

  it('specks asleep cost the early sleep nothing, and one put to sleep and woken counts its quiet time from nought', async () => {
    const world = (await createJoltEngine()).createWorld(KIT_WORLD) as JoltWorld
    ground(world)
    const h = KIT_WORLD.fixedStep ?? 1 / 60
    const specks = Array.from({ length: 200 }, (_, i) => world.createBody({ shape: CHIP, motion: 'dynamic', mass: 0.01, position: [(i % 20) * 0.2, 0.0105, Math.floor(i / 20) * 0.2], layer: 'speck', sleep: SPECK_SLEEP, user: i }))
    for (let i = 0; i < Math.ceil(2 / h); i++) world.stepFixed(h)
    expect(specks.filter((speck) => !world.isSleeping(speck))).toEqual([])
    let looked = 0
    const get = world.bodies.get.bind(world.bodies)
    world.bodies.get = (key: number) => {
      looked++
      return get(key)
    }
    const quiet = Math.ceil(SPECK_SLEEP.after / h)
    const one = specks[0]!
    // part of its quiet time, then asleep by another hand and woken: the time it had does not count
    world.wake(one)
    for (let i = 0; i < quiet - 2; i++) world.stepFixed(h)
    world.sleep(one)
    for (let i = 0; i < 5; i++) world.stepFixed(h)
    world.wake(one)
    let slept = -1
    for (let i = 0; i < quiet * 3 && slept < 0; i++) {
      world.stepFixed(h)
      if (world.isSleeping(one)) slept = i + 1
    }
    expect(slept).toBeGreaterThanOrEqual(quiet)
    // a few looks a step at the awake one, never the 199 asleep
    expect(looked).toBeLessThan(10 * (2 * quiet + 5 + slept))
    world.dispose()
  })

  it('a stand-in that moves with a hull pushes the debris it meets', async () => {
    const world = (await createJoltEngine()).createWorld(KIT_WORLD)
    ground(world)
    const proxy = world.createBody({ shape: BOX, motion: 'kinematic', position: [0, 0.5, 0], layer: 'vehicleProxy', user: 1 })
    const piece = world.createBody({ shape: { kind: 'box', half: [0.2, 0.2, 0.2] }, motion: 'dynamic', mass: 5, position: [1.0, 0.2, 0], layer: 'debris', user: 2 })
    const pose = new Float64Array(7)
    for (let i = 1; i <= 60; i++) {
      world.moveKinematic(proxy, [i * 0.03, 0.5, 0], [0, 0, 0, 1], 1 / 60)
      world.step(1 / 60)
    }
    world.readPose(piece, pose, 0)
    expect(pose[0]).toBeGreaterThan(1.5)
    world.dispose()
  })
})
