import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createSurfaceSnapshot } from '../src/surface-snapshot'
import { raycastMeshesLikeThree } from '../src/tri-index'

/** A small deterministic generator: the same tree and rays on every run. */
function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
}

const keep = (o: THREE.Object3D): boolean => o.visible && !o.userData.decal

/** A body of nested pivots and meshes (boxes, spheres, one with its matrix set by hand), under a scene node that moves too. */
function body(seed: number): {
  scene: THREE.Scene
  holder: THREE.Group
  root: THREE.Group
  pivots: THREE.Object3D[]
  meshes: THREE.Mesh[]
} {
  const next = rng(seed)
  const scene = new THREE.Scene()
  const holder = new THREE.Group()
  const root = new THREE.Group()
  scene.add(holder)
  holder.add(root)
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  const pivots: THREE.Object3D[] = [root]
  const meshes: THREE.Mesh[] = []
  for (let i = 0; i < 40; i++) {
    const parent = pivots[Math.floor(next() * pivots.length)]!
    const geometry = i % 3 === 0 ? new THREE.SphereGeometry(0.1 + next() * 0.3, 8, 6) : new THREE.BoxGeometry(0.1 + next(), 0.1 + next() * 0.5, 0.1 + next())
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(next() * 4 - 2, next() * 1.5, next() * 2 - 1)
    mesh.rotation.set(next(), next(), next())
    parent.add(mesh)
    meshes.push(mesh)
    if (i % 4 === 0) pivots.push(mesh)
  }
  const fixed = meshes[5]!
  fixed.matrixAutoUpdate = false
  fixed.matrix.makeTranslation(0.3, 0.2, 0.1)
  return { scene, holder, root, pivots, meshes }
}

function rays(seed: number, count: number): THREE.Raycaster[] {
  const next = rng(seed)
  const out: THREE.Raycaster[] = []
  for (let i = 0; i < count; i++) {
    const origin = new THREE.Vector3(next() * 8 - 4, next() * 4 - 1, next() * 6 - 3)
    const target = new THREE.Vector3(next() * 4 - 2, next() * 1.5, next() * 2 - 1)
    const r = new THREE.Raycaster(origin, target.sub(origin).normalize())
    // short rays (a puff's step) and long ones (a round)
    r.far = i % 3 === 0 ? 0.05 + next() * 0.5 : 30
    out.push(r)
  }
  return out
}

/** What the drawn body answered before the snapshot: every matrix brought up to date by three.js, the meshes listed again, three.js's own raycast. */
function reference(root: THREE.Object3D, raycaster: THREE.Raycaster): THREE.Intersection[] {
  root.updateWorldMatrix(true, true)
  const meshes: THREE.Object3D[] = []
  const walk = (o: THREE.Object3D): void => {
    if (!keep(o)) return
    if ((o as THREE.Mesh).isMesh) meshes.push(o)
    for (const c of o.children) walk(c)
  }
  for (const c of root.children) walk(c)
  return raycaster.intersectObjects(meshes, false)
}

const brief = (
  hits: ReadonlyArray<{
    distance: number
    object: THREE.Object3D
    faceIndex?: number | null
    point: THREE.Vector3
  }>,
): unknown[] => hits.map((h) => [h.object.id, h.faceIndex, h.distance, h.point.toArray()])

describe('surface snapshot of a drawn body', () => {
  it('answers each ray as three.js does after updateWorldMatrix, while pivots turn, meshes hide, nodes come and go and the holder moves', () => {
    const b = body(7)
    const snap = createSurfaceSnapshot(THREE, b.root, keep)
    const next = rng(99)
    let compared = 0
    let hits = 0
    for (let round = 0; round < 30; round++) {
      // the changes a car goes through between two rays: a door turns, the body moves, a pane breaks off, a decal lands, a dent recuts a panel
      const change = round % 8
      const pivot = b.pivots[1 + Math.floor(next() * (b.pivots.length - 1))]!
      if (change === 0) pivot.rotation.y += 0.4
      if (change === 1) b.holder.position.x += 0.25
      if (change === 2) b.meshes[Math.floor(next() * b.meshes.length)]!.visible = round % 16 < 8
      if (change === 3) {
        const loose = b.meshes[Math.floor(next() * b.meshes.length)]!
        if (loose.parent && loose.parent !== b.root) b.root.attach(loose)
      }
      if (change === 4) {
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial())
        decal.userData.decal = round % 16 < 8
        pivot.add(decal)
      }
      if (change === 5) b.meshes[Math.floor(next() * b.meshes.length)]!.geometry = new THREE.BoxGeometry(1.2, 0.4, 0.8)
      if (change === 6) {
        const m = b.meshes[Math.floor(next() * b.meshes.length)]!
        m.geometry.translate(0, 0.3, 0)
        m.geometry.computeBoundingSphere()
      }
      if (change === 7) b.meshes[5]!.matrix.makeTranslation(-0.4, 0.1 * round, 0)
      for (const r of rays(round + 1, 60)) {
        const got = snap.raycast(r)
        const want = reference(b.root, r)
        expect(brief(got)).toEqual(brief(want))
        compared++
        hits += got.length
      }
    }
    expect(compared).toBe(1800)
    expect(hits).toBeGreaterThan(300)
  })

  it('leaves the matrices as updateWorldMatrix(true, true) does, hidden nodes too', () => {
    const b = body(11)
    const snap = createSurfaceSnapshot(THREE, b.root, keep)
    snap.refresh()
    b.meshes[3]!.visible = false
    b.meshes[3]!.position.y += 1
    b.holder.rotation.z = 0.2
    snap.refresh()
    const ours = new Map<number, number[]>()
    b.root.traverse((o) => ours.set(o.id, [...o.matrixWorld.elements]))
    b.root.updateWorldMatrix(true, true)
    b.root.traverse((o) => expect(ours.get(o.id)).toEqual([...o.matrixWorld.elements]))
  })

  it('composes no matrix for a ray when nothing moved since the last one (the old path composed every node of the body)', () => {
    const b = body(3)
    const snap = createSurfaceSnapshot(THREE, b.root, keep)
    const [first, ...rest] = rays(5, 50)
    snap.raycast(first!)
    let composed = 0
    const counted: Array<() => void> = []
    b.root.traverse((o) => {
      const own = o.updateMatrix.bind(o)
      o.updateMatrix = () => {
        composed++
        own()
      }
      counted.push(() => delete (o as Partial<THREE.Object3D>).updateMatrix)
    })
    for (const r of rest) snap.raycast(r)
    expect(composed).toBe(0)
    // one pivot turned: only it and what hangs from it are composed again, once
    const pivot = b.pivots[1]!
    let under = 0
    pivot.traverse(() => under++)
    pivot.rotation.x += 0.3
    for (const r of rest) snap.raycast(r)
    expect(composed).toBe(1)
    for (const undo of counted) undo()
    expect(under).toBeGreaterThan(1)
  })

  it('matches raycastMeshesLikeThree over the same list, ray for ray', () => {
    const b = body(21)
    const snap = createSurfaceSnapshot(THREE, b.root, keep)
    for (const r of rays(8, 300)) expect(brief(snap.raycast(r))).toEqual(brief(raycastMeshesLikeThree(THREE, r, [...snap.refresh()])))
  })
})
