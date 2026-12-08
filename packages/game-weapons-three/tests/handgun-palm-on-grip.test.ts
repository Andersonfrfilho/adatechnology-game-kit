import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { HAND_HOLD, holdOfModel } from '../src/fx/hand-hold'
import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { arsenal } from './support/reload-room'

// Owner, 2026-12-07 ("no revólver a mão está esquisita"): the palms of every handgun were put 14.5 mm off the middle of the grip, but a revolver's grip is
// 15.5 mm (Taurus 82) to 19.6 mm (Colt Python) wide each side, and so are the Five-seveN's, Desert Eagle's, USP's, P99's and P320's: the palm was inside the grip.
const handguns = [...arsenal.weapons.values()]
  .filter((def) => hasWeaponModel(def.id))
  .map((def) => ({ id: def.id, model: buildWeaponModelById(THREE, def.id)! }))
  .filter(({ model }) => (model.parts.family === 'pistol' || model.parts.family === 'revolver') && model.parts.grip && !model.parts.holdRight && !model.parts.holdLeft)

/** The drawn grip's box in the frame of the model's root. */
const gripBox = (model: ReturnType<typeof buildWeaponModelById> & object): THREE.Box3 => {
  model.root.updateWorldMatrix(true, true)
  const toRoot = model.root.matrixWorld.clone().invert()
  const box = new THREE.Box3()
  model.parts.grip!.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.computeBoundingBox()
    box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld)))
  })
  return box
}

describe('the palms of a handgun lie on the sides of its grip, never in it', () => {
  it('the catalogue has them, revolvers among them', () => {
    expect(handguns.length).toBeGreaterThan(20)
    expect(handguns.filter(({ model }) => model.parts.family === 'revolver').length).toBeGreaterThan(3)
  })
  it.each(handguns.map(({ id }) => id))('%s', (id) => {
    const { model } = handguns.find((entry) => entry.id === id)!
    const box = gripBox(model)
    const hold = holdOfModel(THREE, model, 1)
    expect(hold.right!.offset.z - HAND_HOLD.palm, 'the right palm').toBeGreaterThanOrEqual(box.max.z - 1e-4)
    expect(-hold.left!.offset.z - HAND_HOLD.palm, 'the left palm').toBeGreaterThanOrEqual(-box.min.z - 1e-4)
  })
})
