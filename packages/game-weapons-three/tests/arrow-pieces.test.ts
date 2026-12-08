import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { projectileModel, splitArrowModel } from '../src'

// A broken arrow goes into pieces one can see on the ground: the front of the shaft, the back with its fletching, and the point alone when it came off; each with geometry of its own,
// laid as the arrow is (front end at the origin, along -x), together as long as the arrow was.

const lengthOf = (object: THREE.Object3D): number => new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3()).x

describe('splitArrowModel', () => {
  it('cuts the bow arrow at the middle into a front with the point, and a back with the fletching', () => {
    const arrow = projectileModel(THREE, { weapon: 'bow_compound', kind: 'arrow' })!.model
    const whole = lengthOf(arrow)
    const pieces = splitArrowModel(THREE, arrow, 0.5, false)!
    expect(pieces.point).toBeNull()
    expect(pieces.front.length + pieces.back.length).toBeCloseTo(whole, 2)
    expect(pieces.back.model.children.length, 'the shaft and the three fletchings').toBe(4)
    for (const piece of [pieces.front, pieces.back]) {
      const box = new THREE.Box3().setFromObject(piece.model)
      expect(box.max.x, 'front end at the origin').toBeCloseTo(0, 6)
      expect(lengthOf(piece.model)).toBeCloseTo(piece.length, 6)
    }
  })

  it('the point comes away on its own, and nothing is shared with the arrow it was cut from', () => {
    const arrow = projectileModel(THREE, { weapon: 'crossbow', kind: 'arrow' })!.model
    const pieces = splitArrowModel(THREE, arrow, 0.5, true)!
    expect(pieces.point).not.toBeNull()
    expect(pieces.point!.length).toBeLessThan(0.06)
    const owned = new Set<unknown>()
    arrow.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh) owned.add(mesh.geometry).add(mesh.material)
    })
    for (const piece of [pieces.front, pieces.back, pieces.point!]) {
      piece.model.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh) return
        expect(owned.has(mesh.geometry)).toBe(false)
        expect(owned.has(mesh.material)).toBe(false)
      })
    }
  })
})
