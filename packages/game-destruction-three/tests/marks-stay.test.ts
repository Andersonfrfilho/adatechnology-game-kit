import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MESH_DECAL_CAP, Visuals } from '../src/visual'

describe('the marks of the rounds stay on the mesh they hit', () => {
  it('a post that takes a hundred rounds keeps every hole and its crater: the first ones do not go when more arrive', () => {
    const visuals = new Visuals(THREE, false, 1000)
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 6, 16))
    mesh.updateMatrixWorld(true)
    const mv = visuals.makeMeshVis(mesh, 'post')
    const rounds = 100
    const first = new THREE.Vector3(0, -2.5, 0.13)
    for (let i = 0; i < rounds; i++) {
      const point = new THREE.Vector3(0, -2.5 + i * 0.05, 0.13)
      visuals.addSpall(mv, point, new THREE.Vector3(0, 0, 1), 0.05, 0x999999)
      visuals.addHole(mv, point, new THREE.Vector3(0, 0, 1), 0.0076)
    }
    expect(rounds * 2).toBeLessThanOrEqual(MESH_DECAL_CAP)
    expect(mv.decals.length).toBe(rounds * 2)
    const world = new THREE.Vector3()
    expect(mv.decals.some((decal) => decal.obj.getWorldPosition(world).distanceTo(first) < 0.01), 'the first round is still there').toBe(true)
  })
})
