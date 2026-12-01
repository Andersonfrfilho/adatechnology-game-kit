import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { placeOnSlot } from '../src'

/** A drawn item as the catalogue draws it: origin at the bottom centre, y up (a toothbrush 2 x 18 x 2 cm). */
const brush = (): THREE.Object3D => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.02))
  mesh.position.y = 0.09
  const root = new THREE.Group()
  root.add(mesh)
  return root
}

const boxOf = (object: THREE.Object3D): THREE.Box3 => {
  object.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(object)
}

describe('placeOnSlot', () => {
  it('stands an item with its base on the slot', () => {
    const item = brush()
    placeOnSlot(THREE, item, [0.2, 0.8, 0.02])
    const box = boxOf(item)
    expect(box.min.y).toBeCloseTo(0.8, 6)
    expect(box.max.y).toBeCloseTo(0.98, 6)
  })

  for (const lay of ['x', 'z'] as const) {
    it(`lays an item along ${lay}, lying on the slot with its middle on the slot's point`, () => {
      const parent = new THREE.Group()
      const item = brush()
      parent.add(item)
      placeOnSlot(THREE, item, [0.2, 0.8, 0.02], 0, lay)
      expect(item.parent).toBe(parent)
      const box = boxOf(item)
      const size = box.getSize(new THREE.Vector3())
      expect(box.min.y).toBeCloseTo(0.8, 6)
      expect(size.y).toBeCloseTo(0.02, 6)
      expect(lay === 'x' ? size.x : size.z).toBeCloseTo(0.18, 6)
      const middle = box.getCenter(new THREE.Vector3())
      expect(middle.x).toBeCloseTo(0.2, 6)
      expect(middle.z).toBeCloseTo(0.02, 6)
    })
  }
})
