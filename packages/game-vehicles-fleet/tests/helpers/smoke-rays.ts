import * as THREE from 'three'
import { expect } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import type { SurfaceReadCounts, VehicleDestructibleOptions } from '@adatechnology/game-vehicles'
import type { SurfaceRay, SurfaceRayHit, Vec3 } from '@adatechnology/game-contracts'
import { fleetVehicleIds } from '../../src'
import { makeFleetKit } from './kit'

/** The fleet is checked by this many files (smoke-rays-cost-<n>.test.ts), so CI can shard it: vitest shards by file. */
export const SMOKE_PARTS = 4
/** The frames of smoke asked of each vehicle, and the steps of puffs in each (the room asked a burning sedan about 950 a frame). */
export const SMOKE_FRAMES = 4
export const STEPS_PER_FRAME = 400

/**
 * What a step of smoke may read of a burnt vehicle, at most, on average over its frames: meshes whose sphere it tries, boxes of the triangle index it
 * tries (groups, blocks, triangles) and triangles it tests. Measured over the fleet on 2026-12-03: at most 15.1 meshes (fishing_boat), 50.5 boxes
 * (apc_6x6), 0.3 triangles. One by one, as before the pass, a step read every mesh of the vehicle (22 on the bicycle to 586 on the tanker truck) and
 * walked its whole tree; without the groups of the index, up to 278 boxes (city_bus).
 */
export const MESHES_PER_STEP = 20
export const BOXES_PER_STEP = 80
export const TRIANGLES_PER_STEP = 2

/** The ids of part `part` (0-based) of the fleet, dealt round-robin so a new model lands in a part of its own. */
export const smokePartIds = (part: number): string[] => fleetVehicleIds.filter((_, index) => index % SMOKE_PARTS === part)

/** A small deterministic generator: the same steps on every run. */
function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
}

const zeroCounts = (): SurfaceReadCounts => ({ rays: 0, walks: 0, meshes: 0, boxes: 0, triangles: 0 })

/** The steps of the puffs of one frame: short, mostly rising, from inside and around the car's box and the column above it. */
function smokeSteps(box: THREE.Box3, next: () => number): SurfaceRay[] {
  const size = box.getSize(new THREE.Vector3())
  const steps: SurfaceRay[] = []
  for (let i = 0; i < STEPS_PER_FRAME; i++) {
    const origin: Vec3 = [box.min.x - 0.5 + next() * (size.x + 1), box.min.y + next() * (size.y + 2), box.min.z - 0.5 + next() * (size.z + 1)]
    const direction = new THREE.Vector3(next() - 0.5, 0.6 + next(), next() - 0.5).normalize()
    steps.push({ origin, direction: direction.toArray() as Vec3, maxDistance: 0.02 + next() * 0.28 })
  }
  return steps
}

/** One counter for every vehicle: two vehicles never get the same pass number, as two effects worlds never do. */
let lastPass = 0

/**
 * Builds the model, blows it up as its own tank would (1.2 MJ beside it, the frames after), then steps the smoke of a fire over it for a few frames,
 * each frame one pass. Every step answers as it does on its own, the tree is walked once a frame, and what a step reads stays under the bounds.
 */
export function checkSmokeRays(id: string): void {
  const kit = makeFleetKit('en')
  const item = buildVehicleItem(kit, id)
  const scene = new THREE.Scene()
  item.root.position.set(2, 0, -4)
  item.root.rotation.y = 0.4
  scene.add(item.root)
  const counts = zeroCounts()
  const options: VehicleDestructibleOptions = { id: `${id}_1`, frame: item.root }
  const d = createVehicleDestructible(kit, item.vehicle, options)
  scene.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(item.vehicle.vehicle)
  const centre = box.getCenter(new THREE.Vector3())
  d.hit({ type: 'explosive', point: [centre.x + 0.3, box.min.y + 0.4, centre.z - 0.4], energy: 1_200_000, radius: 6.8 })
  for (let i = 0; i < 5; i++) d.update!(0.1)
  scene.updateMatrixWorld(true)
  const next = rng((fleetVehicleIds as readonly string[]).indexOf(id) + 1)
  const loose = zeroCounts()
  for (let frame = 0; frame < SMOKE_FRAMES; frame++) {
    const pass = ++lastPass
    const steps = smokeSteps(box, next)
    options.surfaceCounts = counts
    const got: Array<SurfaceRayHit | null> = steps.map((step) => d.surfaceRay!({ ...step, pass }))
    // the same steps one by one, as before the pass: the same hits
    options.surfaceCounts = loose
    const alone = steps.map((step) => d.surfaceRay!(step))
    options.surfaceCounts = undefined
    expect(got).toEqual(alone)
  }
  const per = (n: number): number => n / counts.rays
  console.info(
    `smoke over ${id}: per step ${per(counts.meshes).toFixed(1)} meshes, ${per(counts.boxes).toFixed(1)} boxes, ${per(counts.triangles).toFixed(1)} triangles, ${counts.walks} walks in ${SMOKE_FRAMES} frames` +
      ` (one by one: ${(loose.meshes / loose.rays).toFixed(1)} meshes, ${(loose.boxes / loose.rays).toFixed(1)} boxes, ${loose.walks} walks)`,
  )
  expect(counts.rays).toBe(SMOKE_FRAMES * STEPS_PER_FRAME)
  expect(counts.walks).toBe(SMOKE_FRAMES)
  expect(per(counts.meshes)).toBeLessThanOrEqual(MESHES_PER_STEP)
  expect(per(counts.boxes)).toBeLessThanOrEqual(BOXES_PER_STEP)
  expect(per(counts.triangles)).toBeLessThanOrEqual(TRIANGLES_PER_STEP)
}
