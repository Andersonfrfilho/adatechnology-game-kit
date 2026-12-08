import { describe, expect, it } from 'vitest'

import type { BodyId, PhysicsWorld, Vec3, VehicleDesc, WheelDesc } from '@adatechnology/game-physics'

import { BodyLimitError } from '@adatechnology/game-physics'
import { createJoltEngine } from '../src/index'
import type { JoltWorld } from '../src/index'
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

describe('the stand-in boxes keep to their hull', () => {
  const setUp = async (maxBodies?: number): Promise<{ world: JoltWorld; hull: BodyId; standIn: BodyId }> => {
    const world = (await createJoltEngine()).createWorld({ fixedStep: 1 / 60, ...(maxBodies ? { maxBodies } : {}) }) as JoltWorld
    ground(world, 40)
    const hull = world.createBody({ ...CHASSIS, position: [0, 5, 0], layer: 'vehicle', gravityFactor: 0, linearVelocity: [6, 0, 0] })
    return { world, hull, standIn: world.standInOf!(hull)! }
  }
  const distance = (world: PhysicsWorld, a: BodyId, b: BodyId): number => {
    const p = new Float64Array(14)
    world.readPose(a, p, 0)
    world.readPose(b, p, 7)
    return Math.hypot(p[0]! - p[7]!, p[1]! - p[8]!, p[2]! - p[9]!)
  }
  const speedOf = (world: PhysicsWorld, id: BodyId): number => {
    const v = new Float64Array(6)
    world.readVelocity(id, v, 0)
    return Math.hypot(v[0]!, v[1]!, v[2]!)
  }

  it('the body is there from the hull\'s making, and a body limit met by it takes the hull back out', async () => {
    const { world, standIn } = await setUp()
    expect(world.has(standIn)).toBe(true)
    world.dispose()
    const full = (await createJoltEngine()).createWorld({ fixedStep: 1 / 60, maxBodies: 2 }) as JoltWorld
    ground(full, 40)
    expect(() => full.createBody({ ...CHASSIS, layer: 'vehicle' })).toThrow(BodyLimitError)
    expect(full.bodies.size).toBe(1)
    full.dispose()
  })

  it('a hull put far away while awake takes its boxes along at once', async () => {
    const { world, hull, standIn } = await setUp()
    for (let i = 0; i < 10; i++) world.stepFixed(1 / 60)
    world.setPose(hull, [2, 5, 0], [0, 0, 0, 1], true)
    world.stepFixed(1 / 60)
    // a short move by hand is not motion: the boxes are not thrown after it
    expect(speedOf(world, standIn)).toBeLessThan(12)
    expect(distance(world, hull, standIn)).toBeLessThan(0.3)
    world.setPose(hull, [60, 5, 0], [0, 0, 0, 1], true)
    for (let i = 0; i < 2; i++) world.stepFixed(1 / 60)
    expect(distance(world, hull, standIn)).toBeLessThan(0.3)
    world.dispose()
  })

  it('put back to a saved state, the boxes guess no step from before it', async () => {
    const { world, hull, standIn } = await setUp()
    for (let i = 0; i < 30; i++) world.stepFixed(1 / 60)
    const saved = world.saveState()
    for (let i = 0; i < 5; i++) world.stepFixed(1 / 60)
    expect(world.restoreState(saved)).toBe(true)
    world.stepFixed(1 / 60)
    expect(speedOf(world, standIn)).toBeLessThan(12)
    expect(distance(world, hull, standIn)).toBeLessThan(0.3)
    world.dispose()
  })

  it('the box around a hull whose centre of mass is off its origin stands where the hull is drawn, and follows a new mass', async () => {
    const world = (await createJoltEngine()).createWorld({ fixedStep: 1 / 60 }) as JoltWorld
    const hull = world.createBody({ shape: { kind: 'compound', children: [{ shape: { kind: 'box', half: [0.5, 0.3, 2] }, position: [0, 1, 1] }] }, motion: 'dynamic', mass: 1000, position: [0, 5, 0], gravityFactor: 0, layer: 'vehicle', user: 2 })
    world.stepFixed(1 / 60)
    const of = (id: BodyId): number[] => {
      const bounds = world.bodies.get(id)!.body.GetWorldSpaceBounds()
      return [bounds.mMin.GetY(), bounds.mMax.GetY(), bounds.mMin.GetZ(), bounds.mMax.GetZ()].map((x) => Math.round(x * 100) / 100)
    }
    const standIn = world.standInOf!(hull)!
    expect(of(standIn)).toEqual(of(hull))
    world.setMassProperties(hull, { mass: 600 })
    expect(world.massOf(world.standInOf!(hull)!)).toBeCloseTo(600, 3)
    world.dispose()
  })

  it('a hull given a new shape gives its boxes its new bounding box', async () => {
    const { world, hull, standIn } = await setUp()
    world.stepFixed(1 / 60)
    const piece = world.createBody({ shape: { kind: 'box', half: [0.1, 0.1, 0.1] }, motion: 'dynamic', mass: 2, layer: 'debris', user: 9, position: [0, 5, 0] })
    world.ignorePair(piece, standIn, true)
    world.setShape(hull, { kind: 'box', half: [0.4, 0.3, 1] })
    // a body of its own for the new box (a shape given to a body leaves heap behind when it goes)
    const now = world.standInOf!(hull)!
    expect(world.has(standIn)).toBe(false)
    expect(world.bodies.size).toBe(4)
    expect(world.ignored.has(world.pairKey(piece, now))).toBe(true)
    const extent = world.bodies.get(now)!.body.GetShape().GetLocalBounds().GetExtent()
    expect([extent.GetX(), extent.GetY(), extent.GetZ()].map((x) => Math.round(x * 100) / 100)).toEqual([0.4, 0.3, 1])
    world.dispose()
  })
})
