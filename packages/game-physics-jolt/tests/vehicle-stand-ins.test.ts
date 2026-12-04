import { describe, expect, it } from 'vitest'

import type { BodyId, PhysicsWorld, Vec3, VehicleDesc, WheelDesc } from '@adatechnology/game-physics'

import { createJoltEngine } from '../src/index'
import { ground } from './scenes'

/**
 * Debris does not meet a hull (`LAYER_PAIRS`): it meets the hull's stand-in boxes, which the engine gives every body of layer `vehicle`, whoever made it. One case per way
 * the engine makes a hull; a new way to make one belongs in `PATHS`.
 */

const HALF: Vec3 = [0.8, 0.3, 2]
const WHEEL: Omit<WheelDesc, 'position' | 'maxSteer' | 'driven'> = { radius: 0.3, width: 0.2, suspensionMin: 0.05, suspensionMax: 0.25, frequency: 1.5, damping: 0.5, maxBrakeTorque: 1500, maxHandBrakeTorque: 0 }
const CHASSIS = { shape: { kind: 'box', half: HALF }, motion: 'dynamic', position: [0, 1, 0], mass: 1000, user: 2 } as const
const CAR: VehicleDesc = {
  chassis: CHASSIS,
  wheels: ([[0.7, 1.4], [-0.7, 1.4], [0.7, -1.4], [-0.7, -1.4]] as const).map(([x, z], i) => ({ ...WHEEL, position: [x, -0.3, z] as Vec3, maxSteer: i < 2 ? 0.6 : 0, driven: i < 2 })),
  maxTorque: 160, minRpm: 1000, maxRpm: 6000, gears: [3.5, 2.0, 1.4], reverseGears: [-3.3], differentialRatio: 4.2, antiRoll: 1000,
}

const PATHS: ReadonlyArray<readonly [string, (world: PhysicsWorld) => BodyId]> = [
  ['a body of layer `vehicle` (`createBody`: the test area\'s physical car)', (world) => world.createBody({ ...CHASSIS, position: [0, HALF[1], 0], layer: 'vehicle' })],
  ['a wheeled vehicle (`createVehicle`: the proving ground)', (world) => world.vehicleBody(world.createVehicle(CAR))],
]

describe('every hull the engine makes has stand-in boxes that debris meets', () => {
  it.each(PATHS)('%s: a piece dropped on it lies on its roof, and the boxes go with the hull', async (_name, make) => {
    const world = (await createJoltEngine()).createWorld({ fixedStep: 1 / 60 })
    ground(world, 40)
    const hull = make(world)
    const piece = world.createBody({ shape: { kind: 'box', half: [0.1, 0.1, 0.1] }, motion: 'dynamic', mass: 2, layer: 'debris', user: 9, position: [0, 3, 0.5] })
    for (let i = 0; i < 120; i++) world.stepFixed(1 / 60)
    const hullPose = new Float64Array(7)
    const piecePose = new Float64Array(7)
    world.readPose(hull, hullPose, 0)
    world.readPose(piece, piecePose, 0)
    expect(piecePose[1]).toBeGreaterThan(hullPose[1]! + HALF[1] - 0.05)
    const standIn = world.standInOf?.(hull)
    expect(standIn).toBeDefined()
    world.removeBody(hull)
    expect(world.has(standIn!)).toBe(false)
    world.dispose()
  })
})
