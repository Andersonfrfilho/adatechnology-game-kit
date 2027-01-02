import { describe, expect, it, vi } from 'vitest'

import type { BodyDesc, Material, PhysicsWorld, Rolling } from '@adatechnology/game-physics'

import { createJoltEngine } from '../src/index'
import { eulerXYZ } from './scenes'

const RADIUS = 0.05
const LYING = eulerXYZ(Math.PI / 2, 0, 0)
const FLOOR: Material = { frictionStatic: 0.7, frictionDynamic: 0.6, restitution: 0, rolling: 0.015, rollingDamping: 0.3 }
const ROUND: Rolling = { coefficient: 0.01, radius: RADIUS, damping: 0.4 }

const makeWorld = async (): Promise<PhysicsWorld> => {
  const world = (await createJoltEngine()).createWorld({ fixedStep: 1 / 60 })
  world.createBody({ shape: { kind: 'box', half: [20, 0.5, 20], convexRadius: 0 }, motion: 'static', position: [0, -0.5, 0], material: FLOOR, user: 0 })
  return world
}

/** A cylinder lying along z, let go rolling along x at `speed` (m/s). */
const cylinder = (x: number, y: number, speed: number, rolling: Rolling = ROUND): BodyDesc => ({
  shape: { kind: 'cylinder', halfHeight: 0.2, radius: RADIUS }, motion: 'dynamic', mass: 2, position: [x, y, 0], rotation: LYING, material: FLOOR, rolling,
  linearVelocity: [speed, 0, 0], angularVelocity: [0, 0, -speed / RADIUS], user: 1,
})

/** The same cylinder as the round part of a compound, with a box within its rim. */
const ofParts = (x: number, speed: number): BodyDesc => ({
  ...cylinder(x, RADIUS + 0.001, speed, { ...ROUND, parts: [{ tag: 1, radius: RADIUS, axis: [0, 0, 1] }] }),
  rotation: [0, 0, 0, 1],
  shape: { kind: 'compound', children: [{ shape: { kind: 'box', half: [0.02, 0.02, 0.1] }, position: [0, 0, 0], tag: 0 }, { shape: { kind: 'cylinder', halfHeight: 0.2, radius: RADIUS }, position: [0, 0, 0], rotation: LYING, tag: 1 }] },
})

const run = (world: PhysicsWorld, steps: number): void => {
  for (let i = 0; i < steps; i++) world.step(1 / 60)
}

// made in this order, the upper can has the lower key: the couple pair is not given in the order the bodies stand in
const SCENES: Record<string, readonly BodyDesc[]> = {
  'a cylinder': [cylinder(0, RADIUS + 0.001, 1.5)],
  'a body with a round part': [ofParts(0, 1.5)],
  'two cans one on the other': [cylinder(0.01, 3 * RADIUS + 0.001, 0.2), cylinder(0, RADIUS + 0.001, 1.5)],
}

describe('rolling bodies and the saved state', () => {
  it.each(Object.keys(SCENES))('%s runs on from a restored state bit for bit', async (name) => {
    // saved at several moments: while it rolls, and as the upper can leaves the lower one
    for (const before of [1, 5, 30]) {
      const world = await makeWorld()
      for (const desc of SCENES[name] ?? []) world.createBody(desc)
      run(world, before)
      const saved = world.saveState()
      const straight: Buffer[] = []
      for (let i = 0; i < 60; i++) {
        run(world, 1)
        straight.push(Buffer.from(world.saveState()))
      }
      expect(world.restoreState(saved)).toBe(true)
      expect(Buffer.from(world.saveState()).equals(Buffer.from(saved)), 'the state just restored').toBe(true)
      for (let i = 0; i < 60; i++) {
        run(world, 1)
        expect(Buffer.from(world.saveState()).equals(straight[i] as Buffer), `saved after ${before} steps, step ${i + 1}`).toBe(true)
      }
      world.dispose()
    }
  })

  it('300 cylinders asleep are not looked at: no body is read in a step', async () => {
    const world = await makeWorld()
    for (let i = 0; i < 300; i++) world.createBody({ ...cylinder(0, 0, 0), position: [((i % 20) - 10) * 0.3, RADIUS + 0.001, (Math.floor(i / 20) - 7) * 0.6] })
    run(world, 300)
    const { J, system } = world as unknown as { J: { Body: { prototype: Record<string, () => unknown> }; EBodyType_RigidBody: number }; system: { GetNumActiveBodies(type: number): number } }
    expect(system.GetNumActiveBodies(J.EBodyType_RigidBody)).toBe(0)
    const spies = ['IsActive', 'GetAngularVelocity', 'GetRotation', 'GetInverseInertia'].map((name) => vi.spyOn(J.Body.prototype, name))
    run(world, 10)
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(0)
    for (const spy of spies) spy.mockRestore()
    world.dispose()
  })
})
