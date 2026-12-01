import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { Visuals, conformSteps } from '../src/visual'

const RADIUS = 0.13

/** A concrete pole stretch drawn as a cylinder (13 cm radius), in a group placed away from the origin, as the room draws the padrão. */
const pole = () => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS, RADIUS, 0.7, 32))
  const root = new THREE.Group()
  root.position.set(-0.65, 0.35, 28.12)
  root.add(mesh)
  root.updateMatrixWorld(true)
  const visuals = new Visuals(THREE, false, 100)
  return { visuals, mesh, mv: visuals.makeMeshVis(mesh, 'pole') }
}

/** The world points of every mark the mesh holds, with the axis of the pole they should lie round. */
const markPoints = (mesh: THREE.Mesh): THREE.Vector3[] => {
  const out: THREE.Vector3[] = []
  for (const child of mesh.children) {
    const decal = child as THREE.Mesh
    decal.updateWorldMatrix(true, false)
    const position = decal.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(decal.matrixWorld))
  }
  return out
}

const offAxis = (point: THREE.Vector3): number => Math.hypot(point.x + 0.65, point.z - 28.12)

describe('a mark on a curved face goes over it, never across it as a flat plate standing out of the silhouette', () => {
  it('a blast patch, a gap shadow and a hole 8 cm across on a 13 cm pole lie on its face, none of their points out in the air', () => {
    const { visuals, mesh, mv } = pole()
    const at = new THREE.Vector3(-0.65, 0.35, 28.12 - RADIUS)
    const normal = new THREE.Vector3(0, 0, -1)
    visuals.addSpall(mv, at, normal, 0.08, 0xb8b4ab)
    visuals.addGapShadow(mv, at, normal, 0.06, 0x333333)
    visuals.addHole(mv, at, normal, 0.03, 7)
    const points = markPoints(mesh)
    // on the face (the cylinder's facets lie up to 0.6 mm inside the radius), a few millimetres off it at most
    for (const p of points) {
      expect(offAxis(p)).toBeGreaterThan(RADIUS - 0.002)
      expect(offAxis(p)).toBeLessThan(RADIUS + 0.004)
    }
    expect(points.length, 'the marks are laid over the face by rings of points').toBeGreaterThan(3 * 12)
  })

  it('on a flat face the mark stays the shared flat disc', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.2))
    const root = new THREE.Group()
    root.add(mesh)
    root.updateMatrixWorld(true)
    const visuals = new Visuals(THREE, false, 100)
    const mv = visuals.makeMeshVis(mesh, 'wall')
    visuals.addSpall(mv, new THREE.Vector3(0, 0, 0.1), new THREE.Vector3(0, 0, 1), 0.08, 0xb8b4ab)
    expect((mesh.children[0] as THREE.Mesh).geometry).toBeInstanceOf(THREE.CircleGeometry)
  })

  it('a mark laid over a pole holds no reference to the face it was laid on once it is drawn (what leaves the scene is let go, CLAUDE.md "Memória")', () => {
    const { visuals, mesh, mv } = pole()
    visuals.addSpall(mv, new THREE.Vector3(-0.65, 0.35, 28.12 - RADIUS), new THREE.Vector3(0, 0, -1), 0.08, 0xb8b4ab)
    const held = Object.values(visuals as unknown as Record<string, unknown>).filter((value) => typeof value === 'object' && value !== null && (value as { object?: unknown }).object === mesh)
    expect(held).toEqual([])
  })

  it('the cost of a mark laid over a pole: a bounded number of triangles tried, the measure the PR records', () => {
    const { visuals, mv } = pole()
    const spy = vi.spyOn(THREE.Ray.prototype, 'intersectTriangle')
    const started = performance.now()
    for (let i = 0; i < 20; i++) visuals.addSpall(mv, new THREE.Vector3(-0.65, 0.2 + i * 0.02, 28.12 - RADIUS), new THREE.Vector3(0, 0, -1), 0.08, 0xb8b4ab)
    const ms = (performance.now() - started) / 20
    const tried = spy.mock.calls.length / 20
    spy.mockRestore()
    console.log(`[conform] per mark: ${tried} triangles tried, ${ms.toFixed(3)} ms`)
    expect(tried).toBeLessThan(2000)
  })

  it('seen from close a mark laid over a pole is round: its outline stands within 0.2 mm of a true circle whatever its size (a fixed 12-sided ring showed its corners)', () => {
    for (const radius of [0.005, 0.02, 0.08]) {
      const { visuals, mesh, mv } = pole()
      visuals.addSpall(mv, new THREE.Vector3(-0.65, 0.35, 28.12 - RADIUS), new THREE.Vector3(0, 0, -1), radius, 0xb8b4ab)
      const decal = mesh.children[0] as THREE.Mesh
      const geometry = decal.geometry as THREE.BufferGeometry & { parameters?: { thetaSegments?: number } }
      const position = geometry.getAttribute('position')
      // the outline: the points farthest from the middle of the disc, in the disc's own plane
      let far = 0
      for (let i = 0; i < position.count; i++) far = Math.max(far, Math.hypot(position.getX(i), position.getY(i)))
      const sides = [...Array(position.count).keys()].filter((i) => Math.hypot(position.getX(i), position.getY(i)) > far * 0.999).length
      const worldRadius = radius
      const sagitta = worldRadius * (1 - Math.cos(Math.PI / Math.max(1, sides)))
      expect(sagitta, `a mark ${radius * 100} cm across: ${sides} sides`).toBeLessThan(0.0002 + 1e-6)
    }
  })

  it('its rings are close enough that the pole between two of them stands within 0.2 mm of the mark', () => {
    const { rings } = conformSteps(0.08, 1 / RADIUS)
    const step = 0.08 / rings
    expect((step * step) / (8 * RADIUS)).toBeLessThanOrEqual(0.0002 + 1e-9)
  })
})
