import * as THREE from 'three'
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

describe('the tow hitch comes out from under the rear skirt, clear of the bumper and the body, on every vehicle of the fleet that can have one', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    const crossings = crossingsOf(id)
    if (crossings === undefined) return
    expect(crossings).toEqual([])
  })
})
