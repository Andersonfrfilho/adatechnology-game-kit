import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { doorShellEdges } from '../src/destructible/door-shell'
import { buildShell, flatNormals } from '../src/destructible/door-shell-build'

/** A bent sheet of triangles in the vehicle's frame, wound towards +z: a skin to close. */
function sheet(): Float32Array {
  const out: number[] = []
  const n = 6
  const at = (i: number, j: number): [number, number, number] => [i * 0.11, j * 0.09, 0.3 + 0.04 * Math.sin(i * 0.7) * Math.cos(j * 0.5)]
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) out.push(...at(i, j), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j), ...at(i + 1, j + 1), ...at(i, j + 1))
  return Float32Array.from(out)
}

describe('the shell made off the main thread is the geometry three.js makes of the same arrays', () => {
  it('gives the normals computeVertexNormals leaves on a geometry without an index', () => {
    const positions = sheet()
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.computeVertexNormals()
    expect(Array.from(flatNormals(positions))).toEqual(Array.from(geometry.getAttribute('normal').array))
  })

  it('gives the bounds computeBoundingBox and computeBoundingSphere leave, and both meshes of a skin with free edges', () => {
    const skin = Array.from(sheet())
    const built = buildShell(skin, doorShellEdges(skin), 1, undefined, 0.2)
    expect(built).not.toBeNull()
    expect(built!.meshes.map((m) => m.inner)).toEqual([false, true])
    for (const mesh of built!.meshes) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(mesh.positions, 3))
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
      const box = geometry.boundingBox!
      const sphere = geometry.boundingSphere!
      expect(Array.from(mesh.bounds)).toEqual([box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z, sphere.center.x, sphere.center.y, sphere.center.z, sphere.radius])
    }
  })

  it('makes nothing of a skin with no corners', () => {
    expect(buildShell([], doorShellEdges([]), 1, undefined, undefined)).toBeNull()
  })
})
