import { performance } from 'node:perf_hooks'

import { describe, expect, it } from 'vitest'

import type { RayHit } from '@adatechnology/game-physics'
import { createJoltEngine } from '../src/index'

/** A lumpy sphere of `n` x `n` rings: a mesh with no flat faces for the build to shortcut. */
const lumpy = (n: number): { vertices: Float32Array; indices: Uint32Array } => {
  const v: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      const th = (i / n) * Math.PI
      const ph = (j / n) * Math.PI * 2
      const r = 1 + 0.05 * Math.sin(7 * th) * Math.cos(5 * ph)
      v.push(r * Math.sin(th) * Math.cos(ph), r * Math.cos(th), r * Math.sin(th) * Math.sin(ph))
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * (n + 1) + j
      const b = a + n + 1
      idx.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  return { vertices: new Float32Array(v), indices: new Uint32Array(idx) }
}

/** The nearest distance along a ray to any triangle of the mesh (Moller-Trumbore), the engine's answer judged by plain geometry. */
const bruteRay = (m: { vertices: Float32Array; indices: Uint32Array }, o: readonly number[], d: readonly number[]): number | null => {
  let best: number | null = null
  const p = (i: number): number[] => [m.vertices[i * 3], m.vertices[i * 3 + 1], m.vertices[i * 3 + 2]]
  for (let t = 0; t < m.indices.length; t += 3) {
    const a = p(m.indices[t]), b = p(m.indices[t + 1]), c = p(m.indices[t + 2])
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]]
    const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]
    if (Math.abs(det) < 1e-9) continue
    const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]]
    const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det
    if (u < 0 || u > 1) continue
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]]
    const w = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det
    if (w < 0 || u + w > 1) continue
    const dist = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det
    if (dist > 0 && (best === null || dist < best)) best = dist
  }
  return best
}

describe('a mesh shape is built for build speed (a car blast made them again, 92 ms in three frames)', () => {
  it('rays meet the mesh where its triangles are, and a new shape is built fast', async () => {
    const engine = await createJoltEngine()
    const world = engine.createWorld({ fixedStep: 1 / 120, maxBodies: 64 })
    const mesh = lumpy(60)
    const id = world.createBody({ shape: { kind: 'trimesh', vertices: mesh.vertices, indices: mesh.indices }, motion: 'static', position: [0, 0, 0], user: 1 })
    world.step(1 / 60)
    const out: RayHit[] = []
    let seed = 12345
    const rand = (): number => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296
    for (let k = 0; k < 200; k++) {
      const dir = [rand() - 0.5, rand() - 0.5, rand() - 0.5]
      const len = Math.hypot(dir[0], dir[1], dir[2])
      const d = dir.map((x) => x / len)
      const from = d.map((x) => -x * 4) as [number, number, number]
      const hit = world.rayFirst(from, d as [number, number, number], 10)
      const want = bruteRay(mesh, from, d)
      if (want === null) expect(hit).toBeNull()
      else {
        expect(hit?.body).toBe(id)
        // the engine reads positions in single precision
        expect(Math.abs((hit?.distance ?? 0) - want)).toBeLessThan(1e-3)
      }
    }
    expect(world.rayAll([0, 5, 0], [0, -1, 0], 10, out)).toBe(1)
    // the cost is the point: 7200 triangles in under 40 ms a shape (the runtime-first build took 12 ms and this one 4.5 ms on the same machine; load makes this a loose bar)
    const start = performance.now()
    for (let k = 0; k < 5; k++) world.setShape(id, { kind: 'trimesh', vertices: mesh.vertices, indices: mesh.indices })
    expect((performance.now() - start) / 5).toBeLessThan(40)
  })
})
