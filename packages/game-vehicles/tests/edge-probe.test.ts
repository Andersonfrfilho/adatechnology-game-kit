import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildEdgeProbe, edgeProbe, trianglesOf } from '../src/destructible/edge-probe'
import { raycastIndexed, triIndexOf } from '../src/tri-index'

/** The bits of a hit: the object and every number of the point, -0 and NaN told apart. */
function bitsOf(hit: { object: THREE.Object3D; point: THREE.Vector3 } | undefined): string {
  if (!hit) return 'none'
  const bits = new Uint32Array(new Float64Array(hit.point.toArray()).buffer)
  return `${hit.object.uuid}:${Array.from(bits).join(',')}`
}

/** A car-like frame turned, moved and scaled, with meshes of every kind a door's edge meets beside it. */
function scene(): { root: THREE.Group; vehicle: THREE.Group; targets: THREE.Object3D[] } {
  const root = new THREE.Group()
  const vehicle = new THREE.Group()
  vehicle.position.set(3.2, 0.4, -1.1)
  vehicle.rotation.set(0.05, 0.9, -0.02)
  vehicle.scale.setScalar(1.05)
  root.add(vehicle)
  const skin = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32).toNonIndexed(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  skin.scale.set(2.2, 0.7, 0.9)
  const liner = new THREE.Mesh(new THREE.TorusKnotGeometry(0.4, 0.12, 120, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide }))
  liner.position.set(-0.6, -0.2, 0.55)
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.02, 9, 5, 1), new THREE.MeshBasicMaterial({ side: THREE.FrontSide }))
  panel.position.set(0.3, 0.1, 0.86)
  // the same plane twice: the hits tie, the first target wins
  const twin = new THREE.Mesh(panel.geometry, new THREE.MeshBasicMaterial({ side: THREE.FrontSide }))
  twin.position.copy(panel.position)
  const ranged = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.1, 16, 60), new THREE.MeshBasicMaterial())
  ranged.geometry.setDrawRange(301, 1500)
  ranged.position.set(0.9, -0.1, 0.7)
  const multi = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), [0, 1, 2, 3, 4, 5].map(() => new THREE.MeshBasicMaterial()))
  multi.position.set(-1.1, 0.25, 0.75)
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial())
  decal.raycast = () => undefined
  decal.position.set(0, 0, 0.95)
  const hidden = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial())
  hidden.layers.disableAll()
  hidden.position.set(0, 0, 0.97)
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1, 0, 0.99), new THREE.Vector3(1, 0, 0.99)]))
  vehicle.add(skin, liner, panel, twin, ranged, multi, decal, hidden, line)
  root.updateMatrixWorld(true)
  return { root, vehicle, targets: [vehicle, ...vehicle.children] }
}

describe('the probe along a door’s edge', () => {
  it.each([1, -1])('answers every ray of side %d as raycastIndexed does, bit for bit, on and off its rectangle', (side) => {
    const { vehicle, targets } = scene()
    const toWorld = vehicle.matrixWorld
    const down = new THREE.Vector3(0, 0, -side).transformDirection(toWorld)
    const rect = { x0: -1.4, x1: 1.3, y0: -0.45, y1: 0.4, start: side * 2, far: 3 }
    // one mesh already indexed by the rays, the others not: both ways in
    triIndexOf((targets[1] as THREE.Mesh).geometry)
    const probe = edgeProbe(THREE, targets, toWorld, down, rect)
    const ray = new THREE.Raycaster()
    ray.layers.enableAll()
    ray.far = rect.far
    let hits = 0
    for (let i = -2; i <= 42; i++)
      for (let j = -2; j <= 22; j++) {
        const x = rect.x0 + ((rect.x1 - rect.x0) * i) / 40
        const y = rect.y0 + ((rect.y1 - rect.y0) * j) / 20
        ray.set(new THREE.Vector3(x, y, rect.start).applyMatrix4(toWorld), down)
        const want = raycastIndexed(THREE, ray, targets).find((h) => !!h.face)
        const got = probe(x, y)
        expect(bitsOf(got)).toBe(bitsOf(want))
        if (got) hits++
      }
    expect(hits).toBeGreaterThan(500)
  })

  it('scanned a piece of each mesh at a time, in any size of piece, answers every ray as scanned whole', () => {
    const { vehicle, targets } = scene()
    const toWorld = vehicle.matrixWorld
    const down = new THREE.Vector3(0, 0, -1).transformDirection(toWorld)
    const rect = { x0: -1.4, x1: 1.3, y0: -0.45, y1: 0.4, start: 2, far: 3 }
    const whole = edgeProbe(THREE, targets, toWorld, down, rect)
    for (const size of [1, 7, 500, 4096]) {
      const built = buildEdgeProbe(THREE, toWorld, down, rect)
      for (const t of targets) for (let from = 0; from === 0 || from < trianglesOf(t); from += size) built.add(t, from, from + size)
      const probe = built.probe(targets, toWorld, down)
      for (let i = -2; i <= 42; i += 2)
        for (let j = -2; j <= 22; j += 2) {
          const x = rect.x0 + ((rect.x1 - rect.x0) * i) / 40
          const y = rect.y0 + ((rect.y1 - rect.y0) * j) / 20
          expect(bitsOf(probe(x, y))).toBe(bitsOf(whole(x, y)))
        }
    }
  })

  it('takes the first of two meshes in the same plane, as the sorted hits do', () => {
    const { vehicle, targets } = scene()
    const toWorld = vehicle.matrixWorld
    const down = new THREE.Vector3(0, 0, -1).transformDirection(toWorld)
    const [panel, twin] = [targets[3]!, targets[4]!]
    for (const pair of [[panel, twin], [twin, panel]]) {
      const probe = edgeProbe(THREE, pair, toWorld, down, { x0: 0, x1: 0.5, y0: 0, y1: 0.2, start: 2, far: 3 })
      expect(probe(0.25, 0.1)?.object).toBe(pair[0])
    }
  })
})
