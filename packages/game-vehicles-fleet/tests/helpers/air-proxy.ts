import * as THREE from 'three'
import { expect } from 'vitest'
import { createDestruction } from '@adatechnology/game-destruction'
import { worldAirSolids } from '@adatechnology/game-destruction-three'
import { Enclosures } from '@adatechnology/game-vfx'
import type { ConfineMove } from '@adatechnology/game-vfx'
import { buildVehicleItem, createVehicleDestructible, MAX_PROXY_BOXES } from '@adatechnology/game-vehicles'
import type { SurfaceReadCounts, VehicleDestructibleOptions } from '@adatechnology/game-vehicles'
import type { ProxyBox, Vec3 } from '@adatechnology/game-contracts'
import { fleetVehicleIds } from '../../src'
import { makeFleetKit } from './kit'

/** The fleet is checked by this many files (air-proxy-<n>.test.ts), so CI can shard it: vitest shards by file. */
export const AIR_PARTS = 4
/** Particles thrown at each vehicle, and the steps (frames) each takes. */
export const PARTICLES = 300
export const STEPS = 90
const DT = 1 / 60
/** A drawn vertex may stand this far (m) out of the proxy: the numbers of the frame it was turned through. */
const DRAWN_SLACK = 1e-4
/** A particle is inside the proxy when it is this far (m) past a box's faces on every axis. */
const INSIDE_DEPTH = 1e-4

/** The ids of part `part` (0-based) of the fleet, dealt round-robin so a new model lands in a part of its own. */
export const airPartIds = (part: number): string[] => fleetVehicleIds.filter((_, index) => index % AIR_PARTS === part)

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
}

/** The boxes of the proxy in the world (the frame placed where the vehicle stands). */
function worldBoxes(proxy: readonly ProxyBox[], frame: THREE.Object3D): Array<{ centre: THREE.Vector3; half: Vec3; toBox: THREE.Quaternion }> {
  const at = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  frame.matrixWorld.decompose(at, turn, new THREE.Vector3())
  return proxy.map((box) => {
    const own = new THREE.Quaternion(box.rotation[0], box.rotation[1], box.rotation[2], box.rotation[3])
    return { centre: new THREE.Vector3(...box.center).applyMatrix4(frame.matrixWorld), half: box.half, toBox: turn.clone().multiply(own).invert() }
  })
}

/** How far `p` is past the faces of the nearest box it is inside (positive inside, on every axis), or the most negative when outside all. */
function depthIn(boxes: ReturnType<typeof worldBoxes>, p: THREE.Vector3): number {
  const local = new THREE.Vector3()
  let deepest = -Infinity
  for (const box of boxes) {
    local.copy(p).sub(box.centre).applyQuaternion(box.toBox)
    const depth = Math.min(box.half[0] - Math.abs(local.x), box.half[1] - Math.abs(local.y), box.half[2] - Math.abs(local.z))
    deepest = Math.max(deepest, depth)
  }
  return deepest
}

/**
 * Builds the model where the room puts its cars, checks that its proxy holds every vertex it draws, blows it up as its own tank would, then throws smoke at
 * it through the air's real solids (`worldAirSolids` over a destruction world, `Enclosures`): every step from outside the proxy ends outside it, the drawn
 * surface is never read, and a spark (`bodies` false) goes through.
 */
export function checkAirProxy(id: string): void {
  const kit = makeFleetKit('en')
  const item = buildVehicleItem(kit, id)
  const scene = new THREE.Scene()
  item.root.position.set(2, 0, -4)
  item.root.rotation.y = 0.4
  scene.add(item.root)
  scene.updateMatrixWorld(true)
  const counts: SurfaceReadCounts = { rays: 0, walks: 0, meshes: 0, boxes: 0, triangles: 0 }
  const options: VehicleDestructibleOptions = { id: `${id}_1`, frame: item.root, surfaceCounts: counts }
  const d = createVehicleDestructible(kit, item.vehicle, options)
  const proxy = d.proxy!() ?? []
  expect(proxy.length).toBeGreaterThan(0)
  expect(proxy.length).toBeLessThanOrEqual(MAX_PROXY_BOXES)

  // the proxy holds all that is drawn
  const worstOut = (boxes: ReturnType<typeof worldBoxes>): number => {
    const v = new THREE.Vector3()
    let worst = -Infinity
    item.vehicle.vehicle.traverse((o: THREE.Object3D) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || o.userData.noSurfaceRay) return
      for (let q: THREE.Object3D | null = o; q && q !== item.vehicle.vehicle; q = q.parent) if (!q.visible || q.userData.decal || q.userData.ghost) return
      const position = mesh.geometry.attributes.position!
      for (let i = 0; i < position.count; i++) worst = Math.max(worst, -depthIn(boxes, v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)))
    })
    return worst
  }
  const worst = worstOut(worldBoxes(proxy, item.root))
  expect(worst, `${id}: a drawn vertex ${worst.toFixed(4)} m out of the proxy`).toBeLessThanOrEqual(DRAWN_SLACK)

  const world = createDestruction({ seed: 1 })
  const at = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  item.root.matrixWorld.decompose(at, turn, new THREE.Vector3())
  world.register(d, { position: [at.x, at.y, at.z], rotation: [turn.x, turn.y, turn.z, turn.w] })
  const box = new THREE.Box3().setFromObject(item.vehicle.vehicle)
  const centre = box.getCenter(new THREE.Vector3())
  d.hit({ type: 'explosive', point: [centre.x + 0.3, box.min.y + 0.4, centre.z - 0.4], energy: 1_200_000, radius: 6.8 })
  for (let i = 0; i < 5; i++) d.update!(0.1)
  scene.updateMatrixWorld(true)
  counts.rays = 0
  // where the blast left the vehicle (tilted, sunk on a lost wheel): the proxy stands there
  const boxes = worldBoxes(d.proxy!() ?? [], item.root)

  const air = new Enclosures()
  let asked = 0
  const solid = worldAirSolids(world)
  air.solid('world', (move, hit, pass) => (asked++, solid(move, hit, pass)))
  const next = rng((fleetVehicleIds as readonly string[]).indexOf(id) + 1)
  const size = box.getSize(new THREE.Vector3())
  const p = new THREE.Vector3()
  const particles: Array<{ p: THREE.Vector3; v: THREE.Vector3; pad: number; spark: boolean }> = []
  while (particles.length < PARTICLES) {
    p.set(box.min.x - 1 + next() * (size.x + 2), box.min.y + next() * (size.y + 1.5), box.min.z - 1 + next() * (size.z + 2))
    if (depthIn(boxes, p) > -0.01) continue
    // toward a point of the vehicle, 0.5 to 4 m/s: the push of a blast, the drift of a fire's smoke
    const aim = new THREE.Vector3(box.min.x + next() * size.x, box.min.y + next() * size.y, box.min.z + next() * size.z)
    const speed = 0.5 + next() * 3.5
    particles.push({ p: p.clone(), v: aim.sub(p).normalize().multiplyScalar(speed), pad: next() < 0.5 ? 0 : 0.05 + next() * 0.3, spark: particles.length % 10 === 0 })
  }
  const move: ConfineMove = { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, pad: 0, inner: -1, bodies: true }
  let sparkThrough = 0
  let deepest = -Infinity
  let steps = 0
  for (let frame = 0; frame < STEPS; frame++) {
    air.beginPass()
    for (const particle of particles) {
      move.x0 = particle.p.x
      move.y0 = particle.p.y
      move.z0 = particle.p.z
      move.x1 = particle.p.x + particle.v.x * DT
      move.y1 = particle.p.y + particle.v.y * DT
      move.z1 = particle.p.z + particle.v.z * DT
      move.pad = particle.pad
      move.bodies = !particle.spark
      if (move.x1 !== move.x0 || move.y1 !== move.y0 || move.z1 !== move.z0) steps++
      const stopped = air.confineMove(move, DT)
      if (stopped) {
        const out = air.out
        particle.p.set(out.x, out.y, out.z)
        // what pushes into the face is taken away: the rest slides along it
        const into = particle.v.x * out.nx + particle.v.y * out.ny + particle.v.z * out.nz
        if (into < 0) particle.v.addScaledVector(new THREE.Vector3(out.nx, out.ny, out.nz), -into)
      } else particle.p.set(move.x1, move.y1, move.z1)
      const depth = depthIn(boxes, particle.p)
      if (particle.spark) {
        if (depth > INSIDE_DEPTH) sparkThrough++
      } else deepest = Math.max(deepest, depth)
    }
    air.endPass()
  }
  console.info(`air over ${id}: ${boxes.length} boxes, drawn ≤ ${Math.max(worst, 0).toFixed(4)} m out, deepest particle ${deepest.toFixed(4)} m, ${sparkThrough} spark steps inside`)
  // one ray a step, none of them on the drawn surface
  expect(asked).toBe(steps)
  expect(counts.rays).toBe(0)
  expect(deepest, `${id}: a particle ended ${deepest.toFixed(4)} m inside the proxy`).toBeLessThanOrEqual(INSIDE_DEPTH)
  // the sparks went in: the car does not stop them
  expect(sparkThrough).toBeGreaterThan(0)
}
