import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { followWith, holdReader, holdsOn } from '../src'

const UP = new THREE.Vector3(0, 0, 1)

describe('a point held to a drawn surface', () => {
  it('goes with the corners of its triangle, as far off it as it was fitted', () => {
    const skin = new THREE.Mesh(new THREE.PlaneGeometry(1, 1))
    const [hold] = holdsOn(THREE, { meshes: [skin], points: [new THREE.Vector3(0.1, 0.2, 0.01)], ways: [UP] })
    const position = skin.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) position.setZ(i, 0.3)
    const at = new THREE.Vector3(), way = new THREE.Vector3()
    holdReader(THREE)(hold!, new THREE.Object3D(), at, way)
    expect(at.distanceTo(new THREE.Vector3(0.1, 0.2, 0.31))).toBeLessThan(1e-6)
    expect(way.dot(UP)).toBeCloseTo(1)
  })
  it('holds nothing where there is no surface under the point', () => {
    expect(holdsOn(THREE, { meshes: [new THREE.Mesh(new THREE.PlaneGeometry(1, 1))], points: [new THREE.Vector3(2, 0, 0)], ways: [UP] })).toEqual([null])
  })
  it('is followed each time the matrices are brought up', () => {
    const root = new THREE.Group(), worn = new THREE.Group()
    root.add(worn)
    let followed = 0
    followWith(worn, () => void followed++)
    root.updateMatrixWorld(true)
    root.updateMatrixWorld(true)
    expect(followed).toBe(2)
  })
})
