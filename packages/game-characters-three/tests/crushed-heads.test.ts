import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createCrushedHeads } from '../src'

const boxOf = (mesh: THREE.InstancedMesh, n: number): THREE.Box3 => {
  const matrix = new THREE.Matrix4()
  mesh.getMatrixAt(n, matrix)
  mesh.geometry.computeBoundingBox()
  return mesh.geometry.boundingBox!.clone().applyMatrix4(matrix)
}

describe('a head under a heel', () => {
  it('goes from the height of a head to flat on the floor in the time the foot takes, wider than it was', () => {
    const scene = new THREE.Group()
    const heads = createCrushedHeads(THREE, scene)
    const mesh = scene.children[0] as THREE.InstancedMesh
    heads.crush({ x: 2, z: -1, yaw: 0.5 })
    const before = boxOf(mesh, 0)
    for (let frame = 0; frame < 12; frame++) heads.update(1 / 60)
    const after = boxOf(mesh, 0)
    expect(before.max.y).toBeGreaterThan(0.15)
    expect(after.max.y).toBeLessThan(0.1)
    expect(after.min.y).toBeGreaterThanOrEqual(-0.03)
    expect(after.max.x - after.min.x).toBeGreaterThan((before.max.x - before.min.x) * 1.4)
    expect(after.getCenter(new THREE.Vector3()).x).toBeCloseTo(2, 1)
    heads.dispose()
    expect(scene.children).toHaveLength(0)
  })

  it('keeps a fixed number of them and forgets them all when cleared', () => {
    const scene = new THREE.Group()
    const heads = createCrushedHeads(THREE, scene, 3)
    const mesh = scene.children[0] as THREE.InstancedMesh
    for (let n = 0; n < 7; n++) heads.crush({ x: n, z: 0, yaw: 0 })
    expect(mesh.count).toBe(3)
    heads.clear()
    for (let n = 0; n < 3; n++) expect(boxOf(mesh, n).getSize(new THREE.Vector3()).length()).toBe(0)
    heads.dispose()
  })
})
