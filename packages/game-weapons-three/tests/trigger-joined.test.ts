import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { cases } from './catalog-cases'
import { surfaceOf, touches } from './support/connected-parts'

/** How far a trigger may be from what it is pinned in, metres: under it no light is seen between them. */
const JOINED = 0.0005

const guns = cases.filter(([id]) => id.startsWith('model/'))

describe('the trigger of every gun comes out of its receiver, frame or grip', () => {
  it.each(guns)('%s', (_id, build) => {
    const root = build() as THREE.Object3D
    root.updateMatrixWorld(true)
    const trigger = root.getObjectByName('trigger') as THREE.Mesh | undefined
    if (!trigger) return
    const own = new Set<THREE.Object3D>()
    trigger.traverse((node) => own.add(node))
    const mine = [...own].filter((node) => (node as THREE.Mesh).isMesh) as THREE.Mesh[]
    const box = new THREE.Box3().setFromObject(trigger)
    // what it hangs from is over its middle: a guard it only rests on does not hold it
    const middle = box.getCenter(new THREE.Vector3()).y
    const reached = box.clone().expandByScalar(JOINED)
    const near: THREE.Mesh[] = []
    root.traverseVisible((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && !own.has(mesh) && new THREE.Box3().setFromObject(mesh).intersectsBox(reached)) near.push(mesh)
    })
    const upper = mine.map(surfaceOf).map(({ triangles, points }) => ({ triangles: triangles.filter(({ a, b, c }) => Math.max(a.y, b.y, c.y) > middle), points: points.filter(({ y }) => y > middle) }))
    expect(near.map(surfaceOf).some((other) => upper.some((part) => touches(part, other, JOINED) || other.points.some((point) => point.y > middle && part.triangles.some((face) => face.closestPointToPoint(point, new THREE.Vector3()).distanceTo(point) <= JOINED))))).toBe(true)
  })
})
