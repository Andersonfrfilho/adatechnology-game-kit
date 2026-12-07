import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createPlayerAvatar } from '../src'

const BODIES = [{ seed: 1 }, { seed: 4242 }, { seed: 7, fem: true }, { seed: 91 }, { seed: 12, fem: true }]
const PITCHES = [0.5, 0, -0.5]
const DEPTH_TOLERANCE = 0.002

type RigArm = { readonly g: THREE.Object3D; readonly el: THREE.Object3D }

const meshesUnder = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) meshes.push(child as THREE.Mesh)
  })
  return meshes
}

const worldPositions = (mesh: THREE.Mesh): THREE.Vector3[] => {
  const attribute = mesh.geometry.getAttribute('position')
  return Array.from({ length: attribute.count }, (_, index) => new THREE.Vector3().fromBufferAttribute(attribute, index).applyMatrix4(mesh.matrixWorld))
}

const worldTriangles = (mesh: THREE.Mesh): THREE.Triangle[] => {
  const points = worldPositions(mesh)
  const index = mesh.geometry.index
  const corners = index ? Array.from(index.array) : points.map((_, corner) => corner)
  const triangles: THREE.Triangle[] = []
  for (let corner = 0; corner + 2 < corners.length; corner += 3) triangles.push(new THREE.Triangle(points[corners[corner]!]!, points[corners[corner + 1]!]!, points[corners[corner + 2]!]!))
  return triangles
}

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)]

// depth of the point inside the closed surface along its shortest axis ray; 0 when any axis ray leaves with an even crossing count
const depthInside = (point: THREE.Vector3, triangles: readonly THREE.Triangle[]): number => {
  let shortest = Infinity
  const hit = new THREE.Vector3()
  for (const axis of AXES) {
    const ray = new THREE.Ray(point, axis)
    const distances = triangles.flatMap((triangle) => (ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, hit) ? [hit.distanceTo(point)] : []))
    if (distances.length % 2 === 0) return 0
    shortest = Math.min(shortest, ...distances)
  }
  return shortest
}

describe('the armed arms hold the weapon without passing through each other', () => {
  it.each(BODIES)('forearms and hands of %j stay apart at every aim height', (spec) => {
    const counts = PITCHES.map((pitch) => {
      const avatar = createPlayerAvatar(THREE, { spec: { ...spec } })
      for (let step = 0; step < 40; step += 1) avatar.update(1 / 60, { armed: true, pitch })
      avatar.root.updateMatrixWorld(true)
      const [first, second] = (avatar.rig as unknown as { arms: RigArm[] }).arms as [RigArm, RigArm]
      const secondTriangles = meshesUnder(second.el).flatMap(worldTriangles)
      return meshesUnder(first.el).flatMap(worldPositions).filter((point) => depthInside(point, secondTriangles) > DEPTH_TOLERANCE).length
    })
    expect(counts).toEqual([0, 0, 0])
  })
})
