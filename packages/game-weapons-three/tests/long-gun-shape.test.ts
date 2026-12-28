import { LONG_GUNS } from '@adatechnology/game-weapons'
import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById } from '../src'
import { sightLineOf } from '../src/models/sight-line'
import { strayParts, surfaceOf, touches } from './support/connected-parts'

/** The visible meshes of the model. */
const shown = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  root.updateMatrixWorld(true)
  root.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && meshes.push(node as THREE.Mesh)))
  return meshes
}
/** How far the face of a trigger is ahead of its pin, metres. */
const TRIGGER_FACE = 0.008
/** 14 in from the pad to the trigger, and how far a gun may be from it, metres. */
const PULL = { length: 0.3556, off: 0.008 }
/** The line of the sights over the bore, metres: the eye finds it with the cheek on the comb (`long-gun-hands.test.ts`). */
const SIGHTS = { up: 0.0558, off: 0.0006 }

describe.each(Object.keys(LONG_GUNS))('the shape of the %s', (id) => {
  it('is one joined gun with no coincident faces, its trigger held', () => {
    const model = buildWeaponModelById(THREE, id)!
    // the forend rides the tube and the safety goes through the guard or the receiver: they cross with no corner near a face, which this measure does not see
    const through = new Set<THREE.Object3D>()
    for (const part of [model.parts.pump!, model.parts.safetyButton!.part]) part.traverse((node) => through.add(node))
    expect(strayParts(model.root, 0.0015, (mesh) => through.has(mesh))).toEqual([])
    const hits = coincidentFacesOf(model.root as never, { maxHits: Number.POSITIVE_INFINITY })
    expect(hits, describeCoincidentFaces(hits, 4)).toEqual([])
    const trigger = model.parts.trigger as THREE.Mesh, own = surfaceOf(trigger)
    expect(shown(model.root).some((mesh) => mesh !== trigger && touches(own, surfaceOf(mesh), 0.0005))).toBe(true)
  })

  it('has its lofted pieces closed, their faces outward', () => {
    const meshes = shown(buildWeaponModelById(THREE, id)!.root).filter((mesh) => mesh.userData.solids !== undefined && mesh.geometry.getAttribute('normal') !== undefined && mesh.geometry.getAttribute('uv') === undefined)
    expect(meshes.length).toBeGreaterThan(0)
    // the volume the faces enclose, by their winding: negative is inside out
    for (const mesh of meshes) expect(surfaceOf(mesh).triangles.reduce((sum, { a, b, c }) => sum + a.dot(b.clone().cross(c)) / 6, 0)).toBeGreaterThan(0)
  })

  it('has the measures of the hand on its stock, a length of pull and its sights over the comb', () => {
    const model = buildWeaponModelById(THREE, id)!, meshes = shown(model.root)
    const hold = model.parts.frames!.stockHold!
    expect([model.parts.grip!.position.x, model.parts.grip!.position.y, model.parts.grip!.rotation.z]).toEqual([hold.pivot[0], hold.pivot[1], hold.tilt])
    for (const [x, y] of [hold.palm, hold.thumbTop, hold.comb]) {
      const point = model.inner.localToWorld(new THREE.Vector3(x, y, 0))
      const near = Math.min(...meshes.flatMap((mesh) => surfaceOf(mesh).triangles.map((face) => face.closestPointToPoint(point, new THREE.Vector3()).distanceTo(point))))
      const inside = meshes.some((mesh) => new THREE.Box3().setFromObject(mesh).containsPoint(point))
      expect(near < 0.02 && (inside || near < 0.006), `${x},${y}: ${near}`).toBe(true)
    }
    const { x } = model.inner.worldToLocal(model.parts.trigger!.getWorldPosition(new THREE.Vector3()))
    expect(Math.abs(x + TRIGGER_FACE - PULL.length)).toBeLessThan(PULL.off)
    expect(Math.abs(sightLineOf(THREE, model, {} as never).front.y - SIGHTS.up)).toBeLessThan(SIGHTS.off)
  })
})
