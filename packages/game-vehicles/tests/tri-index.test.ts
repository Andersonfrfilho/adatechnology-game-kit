import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { liveTriIndex, raycastMeshesLikeThree, touchTriIndex, triIndexOf } from '../src/tri-index'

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
    expect(Array.from(first.subs)).toEqual(Array.from(fresh.subs))
    pos.setX(7, 5)
    pos.needsUpdate = true
    expect(liveTriIndex(geo)).toBeUndefined()
    expect(Array.from(triIndexOf(geo)!.boxes)).toEqual(Array.from(triIndexOf(geo.clone())!.boxes))
  })
})

describe('the boxes a ray reads above the triangles', () => {
  it('follow a dent: a ray at a pushed-out vertex hits what three.js hits, after rays read the mesh before the dent', () => {
    // a shell of thousands of triangles, so the ray reads it through every level (tree nodes, blocks, runs of triangles)
    const geo = new THREE.SphereGeometry(1, 96, 64).toNonIndexed()
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    mesh.updateMatrixWorld(true)
    const raycaster = new THREE.Raycaster()
    const answers = (target: THREE.Vector3): void => {
      const origin = target.clone().multiplyScalar(3)
      raycaster.set(origin, target.clone().sub(origin).normalize())
      raycaster.far = origin.distanceTo(target) + 0.5
      const plain = raycaster.intersectObject(mesh, false).map((h) => [h.faceIndex, h.distance])
      expect(raycastMeshesLikeThree(THREE, raycaster, [mesh]).map((h) => [h.faceIndex, h.distance])).toEqual(plain)
    }
    // the shared index a dent touches, which the rays then read
    triIndexOf(geo)
    const pos = geo.attributes.position!
    const moved = [12000, 12001, 12002, 30001]
    for (const v of moved) answers(new THREE.Vector3().fromBufferAttribute(pos, v))
    const live = liveTriIndex(geo)
    expect(live).toBeDefined()
    for (const v of moved) pos.setXYZ(v, pos.getX(v) * 1.6, pos.getY(v) * 1.6, pos.getZ(v) * 1.6)
    pos.needsUpdate = true
    touchTriIndex(geo, live!, moved)
    geo.computeBoundingSphere()
    let hits = 0
    for (const v of moved) {
      const target = new THREE.Vector3().fromBufferAttribute(pos, v)
      answers(target)
      raycaster.set(target.clone().multiplyScalar(3), target.clone().multiplyScalar(-1).normalize())
      hits += raycaster.intersectObject(mesh, false).filter((h) => moved.some((m) => Math.floor(m / 3) === h.faceIndex)).length
    }
    // the rays reach the pushed-out triangles, so a tree or a run of triangles left from before the dent would lose them
    expect(hits).toBeGreaterThan(0)
  })
})

describe('what a ray works out per mesh before the triangles', () => {
  it('follows the mesh moving, the bounding sphere shrunk in place and the geometry swapped, as three.js does', () => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32).toNonIndexed(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    mesh.updateMatrixWorld(true)
    const raycaster = new THREE.Raycaster()
    let seed = 11
    const random = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
    const answers = (): number => {
      let hits = 0
      for (let k = 0; k < 60; k++) {
        const target = new THREE.Vector3(random(), random(), random()).normalize().add(mesh.position)
        const origin = target.clone().add(new THREE.Vector3(random(), random(), random()).normalize().multiplyScalar(2.5))
        raycaster.set(origin, target.clone().sub(origin).normalize())
        raycaster.far = 4
        const plain = raycaster.intersectObject(mesh, false).map((h) => [h.faceIndex, h.distance])
        expect(raycastMeshesLikeThree(THREE, raycaster, [mesh]).map((h) => [h.faceIndex, h.distance])).toEqual(plain)
        hits += plain.length
      }
      return hits
    }
    expect(answers()).toBeGreaterThan(0)
    mesh.position.x += 1
    mesh.updateMatrixWorld(true)
    expect(answers()).toBeGreaterThan(0)
    // a sphere shrunk in place: three.js rejects the rays that pass outside it, so the old one must not let them through
    const full = answers()
    mesh.geometry.boundingSphere!.radius = 0.3
    expect(answers()).toBeLessThan(full)
    mesh.geometry = new THREE.SphereGeometry(0.5, 24, 16).toNonIndexed()
    answers()
  })

  it('answers rays along the axes, from the planes of the boxes and over a draw range off the runs of triangles, as three.js does', () => {
    // a box of many segments: its triangle boxes are flat on the axes, so rays along an axis start on their planes
    const geo = new THREE.BoxGeometry(2, 2, 2, 24, 24, 24).toNonIndexed()
    geo.setDrawRange(21, geo.attributes.position!.count - 21 - 33)
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    mesh.updateMatrixWorld(true)
    const raycaster = new THREE.Raycaster()
    const directions = [new THREE.Vector3(0, -1, 0), new THREE.Vector3(-0, 0, 1), new THREE.Vector3(1, 0, -0), new THREE.Vector3(0, 0, -1)]
    let hits = 0
    for (const far of [Infinity, 0.25]) {
      for (const direction of directions) {
        for (let i = -12; i <= 12; i += 3) {
          for (let j = -12; j <= 12; j += 4) {
            const a = i / 12
            const b = j / 12
            const origin = direction.y !== 0 ? new THREE.Vector3(a, 1, b) : direction.z !== 0 ? new THREE.Vector3(a, b, -direction.z) : new THREE.Vector3(-1, a, b)
            raycaster.set(origin, direction)
            raycaster.far = far
            const plain = raycaster.intersectObject(mesh, false).map((h) => [h.faceIndex, h.distance])
            expect(raycastMeshesLikeThree(THREE, raycaster, [mesh]).map((h) => [h.faceIndex, h.distance])).toEqual(plain)
            hits += plain.length
          }
        }
      }
    }
    expect(hits).toBeGreaterThan(0)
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
