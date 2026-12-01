import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { liveTriIndex, touchTriIndex, triIndexOf } from '../src/tri-index'

describe('triangle index', () => {
  it('after touching moved vertices equals a fresh build, and a plain change of the positions drops it', () => {
    const geo = new THREE.SphereGeometry(1, 30, 20).toNonIndexed()
    const first = triIndexOf(geo)!
    const live = liveTriIndex(geo)!
    expect(live).toBe(first)
    const pos = geo.attributes.position!
    const moved = [3, 4, 5, 100, 1001, 2000]
    for (const v of moved) pos.setXYZ(v, pos.getX(v) + 0.7, pos.getY(v) - 0.2, pos.getZ(v) + 0.1)
    pos.needsUpdate = true
    touchTriIndex(geo, live, moved)
    const fresh = triIndexOf(geo.clone())!
    expect(triIndexOf(geo)).toBe(first)
    expect(Array.from(first.boxes)).toEqual(Array.from(fresh.boxes))
    expect(Array.from(first.blocks)).toEqual(Array.from(fresh.blocks))
    pos.setX(7, 5)
    pos.needsUpdate = true
    expect(liveTriIndex(geo)).toBeUndefined()
    expect(Array.from(triIndexOf(geo)!.boxes)).toEqual(Array.from(triIndexOf(geo.clone())!.boxes))
  })
})

describe('a short ray reads the triangles of its own stretch', () => {
  it('answers like three.js for rays of every length, and tests fewer triangles the shorter the ray is', async () => {
    const { raycastMeshesLikeThree } = await import('../src/tri-index')
    const mesh = new THREE.Mesh(new THREE.TorusKnotGeometry(1, 0.3, 200, 24), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    mesh.position.set(0.3, -0.2, 0.1)
    mesh.rotation.set(0.4, 0.2, -0.3)
    mesh.scale.set(1.3, 0.8, 1.1)
    mesh.updateMatrixWorld(true)
    const raycaster = new THREE.Raycaster()
    const tested = (far: number, origin: THREE.Vector3, direction: THREE.Vector3): number => {
      raycaster.set(origin, direction)
      raycaster.near = 0
      raycaster.far = far
      const plain = raycaster.intersectObject(mesh, false)
      const original = THREE.Ray.prototype.intersectTriangle
      let count = 0
      THREE.Ray.prototype.intersectTriangle = function (...args: Parameters<typeof original>) {
        count++
        return original.apply(this, args)
      }
      let hits
      try {
        hits = raycastMeshesLikeThree(THREE, raycaster, [mesh])
      } finally {
        THREE.Ray.prototype.intersectTriangle = original
      }
      expect(hits.map((h) => [h.faceIndex, +h.distance.toFixed(9)])).toEqual(plain.map((h) => [h.faceIndex, +h.distance.toFixed(9)]))
      return count
    }
    let seed = 7
    const random = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
    let whole = 0
    let short = 0
    for (let k = 0; k < 200; k++) {
      // from inside the body's bounds, as a puff of smoke held in a car is
      const origin = new THREE.Vector3(random() * 1.2, random() * 0.8, random() * 0.5)
      const direction = new THREE.Vector3(random(), random(), random()).normalize()
      whole += tested(Infinity, origin, direction)
      tested(1.5, origin, direction)
      tested(0.4, origin, direction)
      short += tested(0.05, origin, direction)
    }
    expect(whole).toBeGreaterThan(0)
    // a step of 5 cm used to test every triangle along the whole line it lies on
    expect(short).toBeLessThan(whole / 4)
  })
})
