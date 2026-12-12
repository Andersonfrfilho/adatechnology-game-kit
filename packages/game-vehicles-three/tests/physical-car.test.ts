// @vitest-environment happy-dom
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { WorkerCoordinator } from '@adatechnology/game-contracts'
import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { JoltWorld } from '@adatechnology/game-physics-jolt'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoomOptions } from '@adatechnology/game-test-room'

import { VEHICLES_AREA_ID, createVehiclesTestModule } from '../src'
import { bodyMassOf } from '../src/crash-parts-math'
import type { VehicleContext, VehicleDestructible, VehicleKit } from '@adatechnology/game-vehicles'
import { framePartsOf } from '../src/test-area/physical-car'
import type { PhysicalCar } from '../src/test-area/physical-car'
import { planHulls } from '../src/worker-kinds'
import type { HullPlanJob } from '../src/worker-kinds'
import { defaultVehicleFleet } from './default-fleet'
import { fakeDocument } from './fake-dom'
import { stubRenderer } from './vehicles-room'

const MODEL = 'compact_hatch'
const WALL_Z = 12
const CRASH_SPEED = 30

interface Scene {
  readonly world: JoltWorld
  readonly loop: ReturnType<typeof createPhysicsLoop>
  readonly room: ReturnType<typeof createTestRoom>
  readonly module: ReturnType<typeof createVehiclesTestModule>
  readonly fixedBodies: number
  readonly seamWorld: JoltWorld | undefined
}

const sceneOf = async (physics: 'jolt' | 'seam', extra: Partial<TestRoomOptions> = {}): Promise<Scene> => {
  const engine = await createJoltEngine()
  const world = engine.createWorld({ ...KIT_WORLD }) as JoltWorld
  const loop = createPhysicsLoop(world)
  // a seam is a world of its own: the one above has the loop, which the room then never steps
  const seamWorld = physics === 'seam' ? (engine.createWorld({ ...KIT_WORLD }) as JoltWorld) : undefined
  world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
  world.createBody({ shape: { kind: 'box', half: [12, 3, 0.5] }, motion: 'static', position: [0, 3, WALL_Z], user: -1 })
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, physics: seamWorld ?? loop, ...extra })
  const module = createVehiclesTestModule({ fleet: defaultVehicleFleet(), locale: 'en', document: fakeDocument as never, three: THREE, vehicles: [MODEL], wrecks: [] })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(VEHICLES_AREA_ID)
  room.clear()
  loop.stepFixed(1)
  const fixedBodies = world.bodyCount
  room.spawn('hatch', [0, 0, -4], 0)
  loop.stepFixed(1)
  return { world, seamWorld, loop, room, module, fixedBodies }
}

const rootOf = (scene: Scene): THREE.Object3D => [...(scene.module.placed as Map<string, { readonly root: THREE.Object3D }>).values()].find((entry) => entry.root.parent)!.root

const carOf = (scene: Scene): PhysicalCar | undefined => {
  return rootOf(scene).userData.physicalCar as PhysicalCar | undefined
}

const stepUntilBuilt = (scene: Scene): PhysicalCar => {
  const car = carOf(scene)!
  for (let frame = 0; frame < 400 && !car.isBuilt(); frame++) scene.loop.stepFixed(1)
  expect(car.isBuilt()).toBe(true)
  return car
}

/** A coordinator with one worker that runs each job in the call's own thread but answers late, as a worker does; `calls` counts the hull plans. */
const lateWorkers = (): { workers: WorkerCoordinator; calls: () => number } => {
  let calls = 0
  const workers = {
    run: (kind: { id: string; run(job: unknown): unknown }, job: unknown) => {
      if (kind.id === 'vehicles.hull-plan') calls++
      return new Promise((resolve) => setTimeout(() => resolve(kind.id === 'vehicles.hull-plan' ? planHulls(job as HullPlanJob) : kind.run(job)), 5))
    },
    stats: () => ({ workers: 1, kinds: [] }),
  } as unknown as WorkerCoordinator
  return { workers, calls: () => calls }
}

describe('TS.4: the room car on the engine loop', () => {
  it('on the loop the car has its bodies in the loop world, drops parts when it hits a wall, and detach leaves the world as it was', async () => {
    const scene = await sceneOf('jolt')
    const { world, loop } = scene
    expect(world.bodyCount).toBe(scene.fixedBodies)
    const car = stepUntilBuilt(scene)
    // the hull and its stand-in boxes, one body each
    expect(world.bodyCount).toBe(scene.fixedBodies + 2)
    expect(world.has(car.chassis()!)).toBe(true)
    expect(world.has(world.standInOf!(car.chassis()!)!)).toBe(true)
    world.setVelocity(car.chassis()!, [0, 0, CRASH_SPEED], [0, 0, 0])
    // the host's frame ticks the car's own `update` (its consequence queue hands the torn parts to the physics): the loop here steps only the fixed world
    const destructible = rootOf(scene).userData.destructible as VehicleDestructible
    for (let step = 0; step < 900; step++) {
      loop.stepFixed(1)
      destructible.update!(1 / 60)
    }
    const stats = car.parts()!.stats()
    expect(stats.events).toBeGreaterThan(0)
    expect(stats.released).toBeGreaterThan(0)
    // the ground follows the moving car (tiles join the world), so the car's own bodies are counted by id, not by the world's total
    const chassis = car.chassis()!
    const partBodies = [...car.parts()!.partBodies().values()]
    expect(world.has(chassis)).toBe(true)
    expect(partBodies.length).toBe(stats.released)
    for (const id of partBodies) expect(world.has(id)).toBe(true)
    console.log(JSON.stringify({ name: 'ts4-crash', blows: stats.blows, events: stats.events, released: stats.released, hitParts: [...stats.hitParts] }))
    scene.room.clear()
    loop.stepFixed(1)
    expect(world.has(chassis)).toBe(false)
    for (const id of partBodies) expect(world.has(id)).toBe(false)
    scene.room.dispose()
    world.dispose()
  }, 240000)

  it('a parked car settles at the height it is drawn and sleeps', async () => {
    const scene = await sceneOf('jolt')
    const car = stepUntilBuilt(scene)
    const root = rootOf(scene)
    const centre = bodyMassOf(framePartsOf(THREE, root.userData.destructible as VehicleDestructible, root)).centre
    const drawn = root.localToWorld(new THREE.Vector3(...centre)).y
    for (let step = 0; step < 600 && !scene.world.isSleeping(car.chassis()!); step++) scene.loop.stepFixed(1)
    expect(scene.world.isSleeping(car.chassis()!)).toBe(true)
    expect(Math.abs(root.localToWorld(new THREE.Vector3(...centre)).y - drawn)).toBeLessThanOrEqual(0.02)
    scene.room.dispose()
    scene.world.dispose()
  }, 240000)

  it('its tank blast lifts the chassis body by its own mass, and the drawing rides on the body, not on a script of its own', async () => {
    const scene = await sceneOf('jolt')
    const car = stepUntilBuilt(scene)
    const root = rootOf(scene)
    const vehicle = root.userData.vehicle as VehicleContext
    const kit = root.userData.kit as VehicleKit
    for (let step = 0; step < 600 && !scene.world.isSleeping(car.chassis()!); step++) scene.loop.stepFixed(1)
    const pose = new Float64Array(7)
    scene.world.readPose(car.chassis()!, pose, 0)
    const rest = pose[1]!
    const drawnRest = vehicle.vehicle.position.y
    kit.explode(vehicle, { now: true })
    kit.tick(vehicle, 1 / 60)
    const lift = vehicle.blast?.lift as { readonly speed: number } | undefined
    let peak = 0
    for (let step = 0; step < 120; step++) {
      scene.loop.stepFixed(1)
      kit.tick(vehicle, 1 / 60)
      scene.world.readPose(car.chassis()!, pose, 0)
      peak = Math.max(peak, pose[1]! - rest)
      expect(vehicle.vehicle.position.y).toBe(drawnRest)
    }
    // the compact hatch's 55 l of petrol: about 3.2 m/s off the ground, half a metre up as a free body (the engine's body is a little heavier with its wheels)
    expect(lift?.speed ?? 0).toBeGreaterThan(2.5)
    expect(peak).toBeGreaterThan(0.2)
    expect(peak).toBeLessThan(0.8)
    scene.room.dispose()
    scene.world.dispose()
  }, 240000)

  it('the hull plan goes through the host workers and the car is built when it is back', async () => {
    const { workers, calls } = lateWorkers()
    const scene = await sceneOf('jolt', { workers })
    const car = carOf(scene)!
    for (let frame = 0; frame < 60; frame++) scene.loop.stepFixed(1)
    expect(car.isBuilt()).toBe(false)
    for (let frame = 0; frame < 200 && !car.isBuilt(); frame++) {
      await new Promise((resolve) => setTimeout(resolve, 5))
      scene.loop.stepFixed(1)
    }
    expect(calls()).toBe(1)
    expect(car.isBuilt()).toBe(true)
    scene.room.dispose()
    scene.world.dispose()
  }, 240000)

  it('on a seam the host steps itself the module is lent no engine: no body of the car and the drawn pieces fill in as before', async () => {
    const scene = await sceneOf('seam')
    expect(carOf(scene)).toBeUndefined()
    const impl = rootOf(scene).userData.destructible as { colliders(): readonly unknown[]; collidersPending(): boolean }
    for (let call = 0; call < 200 && impl.collidersPending(); call++) impl.colliders()
    expect(impl.collidersPending()).toBe(false)
    scene.room.dispose()
    scene.world.dispose()
    scene.seamWorld?.dispose()
  }, 240000)
})
