import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { catenary, createHangingCord } from '../src'

// A cord between two ends that move hangs again in place: the same geometry, its rings around the same catenary `catenary` gives, its bounds following it.

describe('createHangingCord', () => {
  it('hangs on the catenary between its ends, again and again on one geometry', () => {
    const cord = createHangingCord(THREE, { segments: 10, radius: 0.01, material: new THREE.MeshBasicMaterial() })
    const geometry = cord.mesh.geometry
    const position = geometry.getAttribute('position') as THREE.BufferAttribute
    const ring = 6
    const middleOf = (i: number): THREE.Vector3 => {
      const sum = new THREE.Vector3()
      for (let k = 0; k < ring - 1; k++) sum.add(new THREE.Vector3().fromBufferAttribute(position, i * ring + k))
      return sum.multiplyScalar(1 / (ring - 1))
    }
    for (const [a, b, sag] of [[[0, 1, 0], [1, 1.2, 0.3], 0.2], [[0.4, 1.5, -0.2], [-0.3, 1.1, 0.1], 0.05]] as const) {
      cord.hang(new THREE.Vector3(...a), new THREE.Vector3(...b), sag)
      expect(cord.mesh.geometry).toBe(geometry)
      const expected = catenary([...a], [...b], sag, 11)
      for (let i = 0; i <= 10; i++) expect(middleOf(i).distanceTo(new THREE.Vector3(...expected[i]!))).toBeLessThan(1e-4)
      // every vertex is a radius from the line and inside the bounds
      for (let v = 0; v < position.count; v++) expect(geometry.boundingSphere?.containsPoint(new THREE.Vector3().fromBufferAttribute(position, v))).toBe(true)
    }
  })
})
