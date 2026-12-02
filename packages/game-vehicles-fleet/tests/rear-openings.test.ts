import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * Every leaf the `open_trunk` clip moves, on every vehicle of the fleet: a trunk lid, a tailgate, the gate of a bed, a ramp. The rules are of the
 * body, not of a model, so no vehicle is named here: a new model is checked the day it enters the fleet.
 */

/** The hinge of a leaf is on the body: a surface of the closed vehicle lies this near it, metres. */
const HINGE_ON_BODY = 0.1
/** A leaf that lifts raises its lowest edge at least this much, and one that drops swings at least this far out behind, metres. */
const LIFTS = 0.2
const SWINGS_OUT = 0.2
/** A leaf that drops does not rise over where it stood shut by more than this, metres. */
const DROP_RISE = 0.05
/** A pane stands on a leaf when this much of its depth is over the leaf and its lower edge is no higher than the leaf's top, metres. */
const PANE_OVER_LEAF = 0.1
/** A ray leaves a point this far back, so a face the point lies on counts as cover. */
const RAY_BACK = 0.02

type ZoneBox = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
type Zone = { id: string; type: string; box: ZoneBox; hinge?: string; glass?: THREE.Object3D[] }
type Pose = { rotation?: [number, number, number] }
type Clip = { id: string; keys: Array<{ parts: Record<string, Pose> }> }

/** Out of the vehicle: up, behind, ahead and to each side, in its own coordinates (+x front, +y up, +z right). */
const OUTWARDS: ReadonlyArray<readonly [string, THREE.Vector3]> = [
  ['up', new THREE.Vector3(0, 1, 0)],
  ['back', new THREE.Vector3(-1, 0, 0)],
  ['front', new THREE.Vector3(1, 0, 0)],
  ['right', new THREE.Vector3(0, 0, 1)],
  ['left', new THREE.Vector3(0, 0, -1)],
]

const isUnder = (o: THREE.Object3D, root: THREE.Object3D): boolean => {
  for (let q: THREE.Object3D | null = o; q; q = q.parent) if (q === root) return true
  return false
}

const visibleMeshes = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = []
  root.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh)
  })
  return out
}

describe('the rear leaf of every vehicle of the fleet', () => {
  const kit = makeFleetKit('en')
  it.each(fleetVehicleIds)('%s: hinged on the body, opening the way it is built, showing nothing outside the body', (key) => {
    const item = buildVehicleItem(kit, key)
    const d = createVehicleDestructible(kit, item.vehicle, { id: `${key}_rear`, frame: item.root })
    const vehicle = d.vehicle.vehicle as THREE.Object3D
    const zones = (kit as unknown as { zonesOf(c: unknown): Zone[] }).zonesOf(d.vehicle)
    const clips = d.animations() as unknown as Clip[]
    const poses = clips.find((c) => c.id === 'open_trunk')?.keys.at(-1)?.parts ?? {}
    item.root.updateMatrixWorld(true)
    const toVehicle = new THREE.Matrix4().copy(vehicle.matrixWorld).invert()
    const boxOf = (meshes: THREE.Mesh[]): THREE.Box3 => {
      const box = new THREE.Box3()
      for (const m of meshes) box.union(new THREE.Box3().setFromObject(m).applyMatrix4(toVehicle))
      return box
    }
    const ray = new THREE.Raycaster()
    /** Distance from a point of the vehicle's frame to the first of `meshes` along a direction of that frame; Infinity when the ray leaves the vehicle. */
    const reach = (meshes: THREE.Mesh[], from: THREE.Vector3, along: THREE.Vector3, far: number): number => {
      const direction = along.clone().transformDirection(vehicle.matrixWorld)
      ray.set(from.clone().applyMatrix4(vehicle.matrixWorld).addScaledVector(direction, -RAY_BACK), direction)
      ray.far = far
      return ray.intersectObjects(meshes, false)[0]?.distance ?? Infinity
    }
    for (const [id, pose] of Object.entries(poses)) {
      const piv = item.root.getObjectByName(id)
      expect(piv, `${key} ${id}: the clip moves a leaf the vehicle has`).toBeTruthy()
      if (!piv) continue
      const zone = zones.find((z) => z.id === id)
      const before = new Set(visibleMeshes(vehicle))
      piv.rotation.set(...(pose.rotation ?? [0, 0, 0]))
      item.root.updateMatrixWorld(true)
      // what the opening shows that was not there before (the lining of the luggage space), and the leaf where it stops
      const shown = visibleMeshes(vehicle).filter((m) => !before.has(m) && !isUnder(m, piv))
      const open = boxOf(visibleMeshes(piv))
      piv.rotation.set(0, 0, 0)
      item.root.updateMatrixWorld(true)
      const leaf = visibleMeshes(piv)
      const shut = boxOf(leaf)
      const body = visibleMeshes(vehicle).filter((m) => !shown.includes(m) && !m.userData.decal)

      // 1. with the leaf shut again, nothing the opening showed is outside the body: from each of its corners, every way out of the vehicle is covered
      const outside: string[] = []
      for (const m of shown) {
        const box = boxOf([m])
        const ways = new Set<string>()
        for (let i = 0; i < 8; i++) {
          const corner = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
          for (const [name, along] of OUTWARDS) if (reach(body, corner, along, 8) === Infinity) ways.add(name)
        }
        const s = box.getSize(new THREE.Vector3())
        if (ways.size) outside.push(`${s.x.toFixed(2)}x${s.y.toFixed(2)}x${s.z.toFixed(2)} m seen from ${[...ways].sort().join('/')}`)
      }
      expect(outside, `${key} ${id}: shown outside the closed body`).toEqual([])

      // 2. the hinge is on the body, not in the air over it
      const hinge = piv.position.clone()
      const nearest = Math.min(...[...OUTWARDS, ['down', new THREE.Vector3(0, -1, 0)] as const].map(([, along]) => reach(body, hinge, along, 1)))
      expect(nearest, `${key} ${id}: distance from the hinge to the body`).toBeLessThan(HINGE_ON_BODY)

      // 3. a leaf hinged at its foot drops out behind; every other lifts
      if (zone?.hinge === 'down') {
        expect(open.max.y - shut.max.y, `${key} ${id}: a gate hinged at its foot does not rise`).toBeLessThan(DROP_RISE)
        expect(shut.min.x - open.min.x, `${key} ${id}: a gate hinged at its foot swings out behind`).toBeGreaterThan(SWINGS_OUT)
      } else {
        // its lowest edge rises: a tailgate that stands upright swings about its top, which stays where it was
        expect(open.min.y - shut.min.y, `${key} ${id}: the leaf lifts`).toBeGreaterThan(LIFTS)
      }

      // 4. a window that stands on the leaf goes with it (a tailgate takes the rear window; a sedan's is in front of its lid)
      const painted = boxOf(leaf.filter((m) => !m.userData.glass))
      for (const pane of zones.filter((z) => z.type === 'glass').flatMap((z) => z.glass ?? [])) {
        if (!pane.visible || !pane.parent) continue
        const box = boxOf([pane as THREE.Mesh])
        const across = Math.min(box.max.z, painted.max.z) - Math.max(box.min.z, painted.min.z) > (box.max.z - box.min.z) / 2
        const over = isUnder(pane, piv) ? false : painted.max.x - box.min.x > PANE_OVER_LEAF && box.min.y < painted.max.y && box.max.y > painted.max.y && across
        expect(over, `${key} ${id}: a window stands on the leaf and stays behind when it opens`).toBe(false)
      }
    }
    d.dispose?.()
    kit.dispose(item.vehicle)
  }, 120000)
})
