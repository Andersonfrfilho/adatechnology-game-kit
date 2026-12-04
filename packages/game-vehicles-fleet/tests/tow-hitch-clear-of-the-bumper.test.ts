import * as THREE from 'three'
import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'

import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * The tow hitch of every vehicle of the fleet that can have one comes out from under the rear skirt: no part of the drawn body (the painted panels, the
 * plastic or chrome bumper, a step, the frame) crosses any piece of it (the receiver, the neck, the ball). Before, its bar went straight through the
 * middle of the rear bumper and the ball hung in front of it. The hitch is forced on every model, so the seeded choice does not hide one. It does not
 * judge how the hitch looks, only that it is clear of the body.
 */

/** A piece of the hitch is shrunk by this before it is tested against the paint (m): touching the skin is fitting, crossing it is not. */
const TOUCH = 0.002

const kit = makeFleetKit()

/** The body's triangles (every visible mesh but the hitch and the decals) that cross a piece of the hitch, per piece and mesh. */
const crossingsOf = (id: string): Array<{ piece: string; panel: string }> | undefined => {
  const item = buildVehicleItem(kit, id)
  const d = createVehicleDestructible(kit, item.vehicle, { id: `${id}_hitch`, frame: item.root, hitch: true })
  const part = d.model.parts.find((p) => p.id === 'tow_hitch')
  if (!part) return undefined
  const vehicle = d.vehicle.vehicle as THREE.Object3D
  item.root.updateMatrixWorld(true)
  const hitch = vehicle.children.find((o) => !(o as THREE.Mesh).isMesh && o.userData.noFollow && o.position.toArray().every((v, i) => Math.abs(v - part.box.center[i]!) < 1e-9))
  expect(hitch, `${id}: the hitch is not drawn`).toBeTruthy()
  const pieces: Array<{ name: string; box: THREE.Box3; mesh: THREE.Object3D }> = []
  hitch!.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) pieces.push({ name: (o as THREE.Mesh).geometry.type, box: new THREE.Box3().setFromObject(o).expandByScalar(-TOUCH), mesh: o })
  })
  const found: Array<{ piece: string; panel: string; mesh: THREE.Object3D }> = []
  const triangle = new THREE.Triangle()
  vehicle.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || !mesh.visible || mesh.userData.decal || pieces.some((p) => p.mesh === mesh)) return
    const whole = new THREE.Box3().setFromObject(mesh)
    const near = pieces.filter((p) => whole.intersectsBox(p.box))
    if (!near.length) return
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    const at = (k: number): number => (index ? index.getX(k) : k)
    for (let t = 0; t + 2 < count; t += 3) {
      triangle.a.fromBufferAttribute(position, at(t)).applyMatrix4(mesh.matrixWorld)
      triangle.b.fromBufferAttribute(position, at(t + 1)).applyMatrix4(mesh.matrixWorld)
      triangle.c.fromBufferAttribute(position, at(t + 2)).applyMatrix4(mesh.matrixWorld)
      for (const p of near) if (p.box.intersectsTriangle(triangle) && !found.some((f) => f.piece === p.name && f.mesh === mesh)) found.push({ mesh, piece: p.name, panel: mesh.name || `${mesh.geometry.type} ${(mesh.material as THREE.MeshStandardMaterial).color?.getHexString() ?? ''}` })
    }
  })
  return found.map(({ piece, panel }) => ({ piece, panel }))
}

/** The receiver's top above the hitch's middle, and its stretch along the vehicle around the middle (m). */
const RECEIVER_TOP = -0.032
const RECEIVER_SPAN: readonly [number, number] = [-0.05, 0.11]
/** Upward rays along the receiver, this far apart (m). */
const RAY_STEP = 0.005
/** A ray holds the receiver when the body is within this above its top (m): the 6 mm kept between them and the rounding of what it runs under. */
const HELD_WITHIN = 0.015
/** At least this many rays hold the receiver: a centimetre of it under the body, as the seat asks, meets two rays 5 mm apart; one ray is a plate's edge. */
const HELD_RAYS = 2
/** How many rays along the receiver find the body right over it, with the hitch forced; undefined when the vehicle takes no hitch (a body with nothing to bolt it under). */
const raysHeldOf = (id: string): number | undefined => {
  const item = buildVehicleItem(kit, id)
  const d = createVehicleDestructible(kit, item.vehicle, { id: `${id}_held`, frame: item.root, hitch: true })
  const part = d.model.parts.find((p) => p.id === 'tow_hitch')
  if (!part) return undefined
  const vehicle = d.vehicle.vehicle as THREE.Object3D
  item.root.updateMatrixWorld(true)
  const meshes: THREE.Object3D[] = []
  vehicle.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh || !o.visible || o.userData.decal) return
    for (let at: THREE.Object3D | null = o; at; at = at.parent) if (at.userData.noFollow) return
    meshes.push(o)
  })
  const [cx, cy] = part.box.center
  const up = new THREE.Vector3(0, 1, 0).transformDirection(vehicle.matrixWorld)
  const inverse = vehicle.matrixWorld.clone().invert()
  const raycaster = new THREE.Raycaster()
  let held = 0
  for (let x = cx + RECEIVER_SPAN[0]; x <= cx + RECEIVER_SPAN[1] + 1e-9; x += RAY_STEP) {
    raycaster.set(new THREE.Vector3(x, cy + RECEIVER_TOP, 0).applyMatrix4(vehicle.matrixWorld), up)
    const hit = raycaster.intersectObjects(meshes, false)[0]
    if (hit && hit.point.clone().applyMatrix4(inverse).y - (cy + RECEIVER_TOP) <= HELD_WITHIN) held++
  }
  return held
}

describe('the tow hitch comes out from under the rear skirt, clear of the bumper and the body, on every vehicle of the fleet that can have one', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    const crossings = crossingsOf(id)
    if (crossings === undefined) return
    expect(crossings).toEqual([])
  })
})

describe('the receiver of the tow hitch is held by the body right over it, on every vehicle of the fleet that can have one', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    const held = raysHeldOf(id)
    if (held === undefined) return
    expect(held, `${id}: nothing of the body right over the receiver, it hangs in the air`).toBeGreaterThanOrEqual(HELD_RAYS)
  })
})

/** The z-fighting pairs a forced hitch adds to its vehicle (CLAUDE.md §13): the vehicle with the hitch drawn against the same vehicle with it hidden. The
 * catalog's guard builds with `kit.build`, which draws no hitch. Undefined when the vehicle takes no hitch. */
const hitchFightsOf = (id: string): string | undefined => {
  const item = buildVehicleItem(kit, id)
  const d = createVehicleDestructible(kit, item.vehicle, { id: `${id}_fights`, frame: item.root, hitch: true })
  const part = d.model.parts.find((p) => p.id === 'tow_hitch')
  if (!part) return undefined
  const vehicle = d.vehicle.vehicle as THREE.Object3D
  const hitch = vehicle.children.find((o) => !(o as THREE.Mesh).isMesh && o.userData.noFollow && o.position.toArray().every((v, i) => Math.abs(v - part.box.center[i]!) < 1e-9))!
  const drawn = coincidentFacesOf(item.root as never, { maxHits: Number.POSITIVE_INFINITY })
  hitch.visible = false
  const without = coincidentFacesOf(item.root as never, { maxHits: Number.POSITIVE_INFINITY })
  hitch.visible = true
  return drawn.length > without.length ? `${drawn.length - without.length} more: ${describeCoincidentFaces(drawn, 4)}` : ''
}

describe('the tow hitch adds no z-fighting to its vehicle, on every vehicle of the fleet that can have one', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    const fights = hitchFightsOf(id)
    if (fights === undefined) return
    expect(fights).toBe('')
  })
})

/** The vehicles that take a hitch when one is forced. Every guard above skips a vehicle that takes none, so this pins the set: a change that drops the
 * hitch from more models (or gives one to a body that cannot hold it) fails here. */
const HITCHED = [
  'compact_hatch',
  'taxi',
  'entry_hatch',
  'electric_hatch',
  'midsize_sedan',
  'police_sedan',
  'highway_police_sedan',
  'quad_bike',
  'beetle',
  'compact_suv',
  'hybrid_suv',
  'midsize_suv',
  'large_suv',
  'compact_pickup',
  'crossover_pickup',
  'midsize_pickup',
  'monster_truck',
  'cargo_van',
  'ambulance',
  'tanker_truck',
  'tractor',
  'troop_truck',
  'apc_6x6',
  'armored_car_6x6',
  'battle_tank',
  'boxy_hatch',
  'family_hatch',
  'rideshare_hatch',
  'turbo_hatch',
  'fastback_sedan',
  'classic_six_sedan',
  'v8_coupe',
]

describe('the vehicles of the fleet that take a tow hitch', () => {
  it('are exactly the ones whose body can hold it', () => {
    const hitched = fleetVehicleIds.filter((id) => {
      const item = buildVehicleItem(kit, id)
      return createVehicleDestructible(kit, item.vehicle, { id: `${id}_which`, frame: item.root, hitch: true }).model.parts.some((p) => p.id === 'tow_hitch')
    })
    expect(hitched).toEqual(HITCHED)
  })
})
