import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'

type Vec3 = [number, number, number]

/** The marks (decal instances) the vehicle holds, each with its world matrix. */
function marks(root: THREE.Object3D): THREE.Matrix4[] {
  const all: THREE.Matrix4[] = []
  root.updateMatrixWorld(true)
  root.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh) || !o.userData.decal) return
    for (let i = 0; i < o.count; i++) {
      const m = new THREE.Matrix4()
      o.getMatrixAt(i, m)
      all.push(m.premultiply(o.matrixWorld))
    }
  })
  return all
}

/**
 * Rounds at the panels that face every way (the hood and the roof up, the lid up and back, a door sideways), each from a slant as a person standing by the car
 * shoots: every mark the round leaves (its entry, its exit under the sheet, the hole through what is behind) lies flat on a surface, never standing across the
 * round's path. The owner's print: holes on the hood that stood up instead of lying in it.
 */
describe('a bullet mark lies flat on the panel it is on, whichever way the panel faces', () => {
  const SHOTS: ReadonlyArray<[string, Vec3, Vec3]> = [
    ['the hood, from a person standing in front', [0.1, 1.55, 4.5], [0.1, 0.9, 1.6]],
    ['the hood, from the side', [-3, 1.7, 1.6], [0.2, 0.9, 1.6]],
    ['the hood, from straight above', [0.2, 3, 1.6], [0.2, 0.9, 1.6]],
    ['the roof, from above and the side', [-2, 3, -0.3], [0, 1.4, -0.3]],
    ['the lid, from behind', [0.2, 1.7, -4.5], [0.2, 1.0, -2.1]],
    ['a door, from the side and ahead', [-3, 1.2, 2], [-0.6, 0.7, 0.2]],
  ]
  for (const [label, from, at] of SHOTS) {
    it(label, () => {
      const kit = makeFleetKit('en')
      const item = buildVehicleItem(kit, 'midsize_sedan')
      const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan_1', frame: item.root })
      item.root.updateMatrixWorld(true)
      const origin = new THREE.Vector3(...from)
      const dir = new THREE.Vector3(...at).sub(origin).normalize()
      const hit = d.surfaceRay!({ origin: origin.toArray() as Vec3, direction: dir.toArray() as Vec3, maxDistance: 20 })
      expect(hit, label).not.toBeNull()
      const before = marks(item.root).length
      d.hit({ type: 'ballistic', point: hit!.point, part: hit!.part, normal: hit!.normal, direction: dir.toArray() as Vec3, energy: 500, caliber: 9 })
      const added = marks(item.root).slice(before)
      expect(added.length).toBeGreaterThan(0)
      const panel = new THREE.Vector3(...hit!.normal).normalize()
      const point = new THREE.Vector3(...hit!.point)
      for (const mark of added) {
        const facing = new THREE.Vector3().setFromMatrixColumn(mark, 2).normalize()
        const where = new THREE.Vector3().setFromMatrixPosition(mark)
        // the entry and the exit under the same sheet lie in the panel's plane (facing out or in), never across it along the round
        if (where.distanceTo(point) < 0.01) expect(Math.abs(facing.dot(panel)), `${label}: a mark at the hit faces ${facing.toArray().map((v) => v.toFixed(2))}`).toBeGreaterThan(0.98)
        // a mark further on (the card behind) lies on the surface it is on: the face found along its own normal faces the same way
        else {
          const ray = new THREE.Raycaster(where.clone().addScaledVector(facing, 0.02), facing.clone().negate(), 0, 0.05)
          const face = ray.intersectObject(item.root, true).find((h) => h.face && !(h.object as THREE.InstancedMesh).isInstancedMesh && !h.object.userData.decal)
          if (!face?.face) continue
          const n = face.face.normal.clone().transformDirection(face.object.matrixWorld)
          expect(Math.abs(n.dot(facing)), `${label}: a mark behind the sheet faces ${facing.toArray().map((v) => v.toFixed(2))}, its surface ${n.toArray().map((v) => v.toFixed(2))}`).toBeGreaterThan(0.9)
        }
      }
    })
  }
})
