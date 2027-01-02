import { describe, expect, it } from 'vitest'

import { createRig, GUIDE, ragdollOfRig } from '@adatechnology/game-characters'
import { KIT_WORLD } from '@adatechnology/game-physics'
import type { BodyId, PhysicsWorld, VehicleDesc, VehicleId, WheelDesc, WorldDesc } from '@adatechnology/game-physics'

import { createJoltEngine } from '../src/index'
import type { JoltWorld } from '../src/index'
import { ground, HATCH, report } from './scenes'

/** Chassis box (bottom at the ground clearance) plus the cabin; the centre of mass follows from the two. */
const BODY_HALF = 0.36
const centreY = HATCH.clearance + BODY_HALF

const wheel = (x: number, z: number, front: boolean): WheelDesc => ({
  position: [x, HATCH.tyre / 2 + 0.15 - centreY, z],
  radius: HATCH.tyre / 2,
  width: 0.185,
  suspensionMin: 0.05,
  suspensionMax: 0.25,
  frequency: 1.5,
  damping: 0.5,
  maxSteer: front ? 0.6 : 0,
  driven: front,
  maxBrakeTorque: 1500,
  maxHandBrakeTorque: front ? 0 : 4000,
})

const hatch = (world: PhysicsWorld, x: number, z: number, speed: number, user: number): VehicleId => {
  const w = HATCH.track / 2
  const l = HATCH.wheelbase / 2
  const desc: VehicleDesc = {
    chassis: {
      shape: {
        kind: 'compound',
        children: [
          { shape: { kind: 'box', half: [HATCH.width / 2, BODY_HALF, HATCH.length / 2] }, position: [0, 0, 0], tag: 0 },
          { shape: { kind: 'box', half: [HATCH.width / 2 - 0.1, 0.27, 1.0] }, position: [0, BODY_HALF + 0.27, -0.2], tag: 1 },
        ],
      },
      motion: 'dynamic',
      position: [x, centreY + 0.05, z],
      mass: HATCH.mass,
      user,
      linearVelocity: [0, 0, speed],
    },
    wheels: [wheel(w, l, true), wheel(-w, l, true), wheel(w, -l, false), wheel(-w, -l, false)],
    maxTorque: 160,
    minRpm: 1000,
    maxRpm: 6000,
    gears: [3.5, 2.0, 1.4, 1.0, 0.8],
    reverseGears: [-3.3],
    differentialRatio: 4.2,
    antiRoll: 1000,
  }
  return world.createVehicle(desc)
}

const CREEP = 3
const FAST = 60 / 3.6
/** The floor as drawn triangles: one-sided, so a body pushed through it would be lost (a solid box would push it back out). */
const meshGround = (world: PhysicsWorld, half: number): void => {
  world.createBody({ shape: { kind: 'trimesh', vertices: [-half, 0, -half, -half, 0, half, half, 0, half, half, 0, -half], indices: [0, 1, 2, 0, 2, 3] }, motion: 'static', position: [0, 0, 0], user: -1 })
}
const rig = createRig({ body: GUIDE, height: 1.8, build: 1 })

/** A dead person pushed over from beside the road and left until asleep: it lies across the car's path around `z`. */
const lyingBody = (world: PhysicsWorld, z: number): readonly BodyId[] => {
  const person = ragdollOfRig({ rig, body: GUIDE, build: 1, at: [-0.9, 0.02, z], user: 9 })
  const made = world.createRagdoll({ ...person, stabilize: true, parts: person.parts.map((part) => ({ ...part, body: { ...part.body, layer: 'corpse' as const } })) })
  for (const body of made.bodies) world.setVelocity(body, [1.6, 0, 0], [0, 0, 0])
  for (let i = 0; i < 360; i++) world.step(1 / 60)
  return made.bodies
}

interface Run {
  readonly speed: number
  readonly z: number
  readonly moved: number
  readonly minY: number
  readonly maxY: number
  readonly maxSpeed: number
  readonly bodySpeedAtEnd: number
  readonly endMinY: number
  readonly belowSteps: number
}

/** Six seconds of a hatch holding `target` m/s over the body at `at`; with `stopAt` it brakes there and stays. */
const drive = async (target: number, at: number, options: { desc?: Partial<WorldDesc>; body?: boolean; stopAt?: number; mesh?: boolean } = {}): Promise<Run> => {
  const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD, ...options.desc }) as JoltWorld
  if (options.mesh) meshGround(world, 300)
  else ground(world, 300)
  const bodies = options.body === false ? [] : lyingBody(world, at)
  const car = hatch(world, 0, 0, target, 1)
  const chassis = world.vehicleBody(car)
  const pose = new Float64Array(7)
  const velocity = new Float64Array(6)
  const start = bodies.map((body) => {
    world.readPose(body, pose, 0)
    return [pose[0] as number, pose[2] as number] as const
  })
  let minY = Infinity
  let maxY = 0
  let maxSpeed = 0
  let bodySpeedAtEnd = 0
  let endMinY = Infinity
  let belowSteps = 0
  for (let i = 0; i < 360; i++) {
    world.readPose(chassis, pose, 0)
    world.readVelocity(chassis, velocity, 0)
    const stopping = options.stopAt !== undefined && (pose[2] as number) >= options.stopAt
    world.driveVehicle(car, { forward: !stopping && (velocity[2] as number) < target ? 1 : 0, right: 0, brake: stopping ? 1 : 0, handBrake: stopping ? 1 : 0 })
    world.step(1 / 60)
    let low = Infinity
    for (const body of bodies) {
      world.readPose(body, pose, 0)
      low = Math.min(low, pose[1] as number)
      world.readVelocity(body, velocity, 0)
      const speed = Math.hypot(velocity[0] as number, velocity[1] as number, velocity[2] as number)
      minY = Math.min(minY, pose[1] as number)
      maxY = Math.max(maxY, pose[1] as number)
      maxSpeed = Math.max(maxSpeed, speed)
      if (i >= 300) bodySpeedAtEnd = Math.max(bodySpeedAtEnd, speed)
    }
    if (low < 0.025) belowSteps++
    endMinY = low
  }
  const moved = Math.max(0, ...bodies.map((body, i) => {
    world.readPose(body, pose, 0)
    return Math.hypot((pose[0] as number) - (start[i]?.[0] ?? 0), (pose[2] as number) - (start[i]?.[1] ?? 0))
  }))
  world.readVelocity(chassis, velocity, 0)
  world.readPose(chassis, pose, 0)
  const run = { speed: velocity[2] as number, z: pose[2] as number, moved, minY, maxY, maxSpeed, bodySpeedAtEnd, endMinY, belowSteps }
  world.dispose()
  return run
}

describe('a car over a lying corpse', () => {
  for (const [name, speed, at] of [['creeping', CREEP, 6], ['from the first metres', CREEP, 3.5], ['at 60 km/h', FAST, 25]] as const) {
    it(`is not stopped ${name}, and the body gives way without sinking or flying off`, async () => {
      const clear = await drive(speed, at, { body: false })
      const over = await drive(speed, at)
      report(`car-corpse ${name}`, { clear, over })
      expect(over.speed).toBeGreaterThan(clear.speed - 0.3)
      expect(over.z).toBeGreaterThan(clear.z - 0.3)
      expect(over.moved).toBeGreaterThan(1)
      expect(over.minY).toBeGreaterThan(0)
      expect(over.maxY).toBeLessThan(1.5)
      // a limb flicked by the bumper, not a launch
      expect(over.maxSpeed).toBeLessThan(speed * 1.6 + 6)
    })
  }

  // a part's centre rests about 5 cm up: squeezed under the car it dips for a moment, and it must come back out
  for (const mesh of [false, true]) {
    it(`that stops on top of it neither loses it through the floor nor shakes it (${mesh ? 'triangle' : 'box'} floor)`, async () => {
      const over = await drive(1.5, 3.5, { stopAt: 1.4, mesh })
      report(`car-corpse stopped on it ${mesh}`, { over })
      expect(Math.abs(over.speed)).toBeLessThan(0.1)
      expect(over.minY).toBeGreaterThan(-0.02)
      expect(over.endMinY).toBeGreaterThan(0.03)
      expect(over.bodySpeedAtEnd).toBeLessThan(0.1)
    })
  }

  it('that crosses it on a floor of triangles leaves it on the floor', async () => {
    for (const [speed, at] of [[CREEP, 6], [FAST, 25]] as const) {
      const over = await drive(speed, at, { mesh: true })
      report(`car-corpse mesh ${Math.round(speed)}`, { over })
      expect(over.z).toBeGreaterThan(at + 5)
      expect(over.minY).toBeGreaterThan(-0.02)
      expect(over.endMinY).toBeGreaterThan(0.03)
    }
  })

  it('parked, takes a body that falls on it without moving', async () => {
    const world = (await createJoltEngine()).createWorld(KIT_WORLD) as JoltWorld
    ground(world)
    const car = hatch(world, 0, 0, 0, 1)
    const chassis = world.vehicleBody(car)
    for (let i = 0; i < 240; i++) world.step(1 / 60)
    const before = new Float64Array(7)
    world.readPose(chassis, before, 0)
    const body = world.createBody({ shape: { kind: 'capsule', halfHeight: 0.7, radius: 0.17 }, motion: 'dynamic', mass: 75, position: [0, 2.6, -0.2], rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2], layer: 'corpse', user: 9 })
    const pose = new Float64Array(7)
    for (let i = 0; i < 360; i++) world.step(1 / 60)
    world.readPose(chassis, pose, 0)
    report('car-corpse dropped on a parked car', { moved: Math.hypot((pose[0] as number) - (before[0] as number), (pose[2] as number) - (before[2] as number)) })
    expect(Math.hypot((pose[0] as number) - (before[0] as number), (pose[2] as number) - (before[2] as number))).toBeLessThan(0.02)
    world.readPose(body, pose, 0)
    expect(pose[1]).toBeGreaterThan(0.15)
    world.dispose()
  })

  it('is stopped by it when the world says corpses hold vehicles', async () => {
    const held = await drive(CREEP, 6, { desc: { corpsesHoldVehicles: true } })
    report('car-corpse held', { held })
    expect(held.speed).toBeLessThan(0.5)
  })
})
