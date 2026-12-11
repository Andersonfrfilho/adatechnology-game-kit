import { describe, expect, it } from 'vitest'

import type { ProxyBox } from '@adatechnology/game-contracts'
import { createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'

import { createProxyFollower } from '../src/proxy-follower'

const BOXES: readonly ProxyBox[] = [
  { center: [-1, 0, 0], half: [1, 0.6, 0.9], rotation: [0, 0, 0, 1] },
  { center: [1, 0.1, 0], half: [1, 0.7, 0.9], rotation: [0, 0, 0, 1] },
]

describe("a vehicle's stand-in boxes on the engine (`createProxyFollower`)", () => {
  it('follow the hull step by step, turning with it, and stand still on it while it sleeps', async () => {
    const world = (await createJoltEngine()).createWorld({ fixedStep: 1 / 60, gravity: [0, 0, 0] })
    const loop = createPhysicsLoop(world)
    // the centre of mass far off the origin (a hull whose pieces are all ahead of it): the origin moves with the turn too, not with the centre's speed alone
    const chassis = world.createBody({
      shape: { kind: 'compound', children: [{ shape: { kind: 'box', half: [2, 0.7, 0.9] }, position: [1.2, 0.3, 0] }] },
      motion: 'dynamic', mass: 1200, layer: 'vehicle', user: 0, position: [0, 1, 0], linearVelocity: [6, 0, 0], angularVelocity: [0.5, 3, 0],
    })
    const follower = createProxyFollower({ world, loop, chassis, boxes: () => BOXES })
    const hull = new Float64Array(7)
    const proxy = new Float64Array(7)
    for (let i = 0; i < 30; i++) loop.stepFixed(1)
    world.readPose(chassis, hull, 0)
    const id = follower.id()
    expect(id).toBeDefined()
    world.readPose(id!, proxy, 0)
    for (let k = 0; k < 3; k++) expect(Math.abs(proxy[k]! - hull[k]!)).toBeLessThan(0.01)
    // the same turn: the dot of the two quaternions is one (or minus one)
    const dot = Math.abs(proxy[3]! * hull[3]! + proxy[4]! * hull[4]! + proxy[5]! * hull[5]! + proxy[6]! * hull[6]!)
    expect(dot).toBeGreaterThan(0.9999)
    world.setVelocity(chassis, [0, 0, 0], [0, 0, 0])
    world.sleep(chassis)
    for (let i = 0; i < 10; i++) loop.stepFixed(1)
    world.readPose(chassis, hull, 0)
    world.readPose(id!, proxy, 0)
    for (let k = 0; k < 3; k++) expect(Math.abs(proxy[k]! - hull[k]!)).toBeLessThan(1e-4)
    // the hull keeps stand-in boxes of its own (its bounding box) when no one names them, and they go with it
    follower.dispose()
    expect(world.has(id!)).toBe(true)
    world.removeBody(chassis)
    expect(world.has(id!)).toBe(false)
    world.dispose()
  })
})
