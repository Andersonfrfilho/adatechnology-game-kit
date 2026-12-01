import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { severGeometry, severSolids } from '../src/sever-mesh'

/** The faces of a geometry drawn as triangles: each one's area and the way it faces (by the winding, as the GPU culls it). */
const faces = (g: THREE.BufferGeometry): Array<{ area: number; facing: THREE.Vector3; centre: THREE.Vector3 }> => {
  const p = g.getAttribute('position')
  const out: Array<{ area: number; facing: THREE.Vector3; centre: THREE.Vector3 }> = []
  for (let k = 0; k + 2 < p.count; k += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(p, k), b = new THREE.Vector3().fromBufferAttribute(p, k + 1), c = new THREE.Vector3().fromBufferAttribute(p, k + 2)
    const cross = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a))
    out.push({ area: cross.length() / 2, facing: cross.normalize(), centre: a.add(b).add(c).divideScalar(3) })
  }
  return out
}

describe('a drawn part cut through at a plane (the stub of a pole whose bars were cut)', () => {
  it('a round post cut at 30 cm is drawn up to 30 cm, its broken top closed by a face looking up, as wide as the post', () => {
    const post = new THREE.CylinderGeometry(0.15, 0.15, 0.9, 24, 3)
    post.translate(0, 0.45, 0)
    const cut = severGeometry(THREE, post, new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3))
    expect(cut.kind).toBe('cut')
    if (cut.kind !== 'cut') return
    cut.geometry.computeBoundingBox()
    const box = cut.geometry.boundingBox!
    expect(box.max.y).toBeLessThanOrEqual(0.3 + 1e-6)
    expect(box.min.y).toBeCloseTo(0, 6)
    // the top: flat at 30 cm, every face of it looking up (out of the cut), and covering the section of the post (a 24-sided ring of 15 cm)
    const top = faces(cut.geometry).filter((f) => Math.abs(f.centre.y - 0.3) < 1e-6 && f.area > 1e-9 && Math.abs(f.facing.y) > 0.99)
    expect(top.every((f) => f.facing.y > 0)).toBe(true)
    const area = top.reduce((s, f) => s + f.area, 0)
    expect(area).toBeCloseTo(0.5 * 24 * 0.15 * 0.15 * Math.sin((2 * Math.PI) / 24), 4)
    // its normals (lit as the plane's) and every other attribute carried along the cut
    const n = cut.geometry.getAttribute('normal')
    expect(n.count).toBe(cut.geometry.getAttribute('position').count)
    expect(cut.geometry.getAttribute('uv').count).toBe(n.count)
  })

  it('a box drawn in six groups of one material is cut too; a mesh all short of the plane is left whole, one all past it goes', () => {
    const box = new THREE.BoxGeometry(0.3, 0.9, 0.3)
    box.translate(0, 0.45, 0)
    const cut = severGeometry(THREE, box, new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4))
    expect(cut.kind).toBe('cut')
    if (cut.kind === 'cut') {
      cut.geometry.computeBoundingBox()
      expect(cut.geometry.boundingBox!.max.y).toBeLessThanOrEqual(0.4 + 1e-6)
      const top = faces(cut.geometry).filter((f) => Math.abs(f.centre.y - 0.4) < 1e-6 && f.facing.y > 0.99)
      expect(top.reduce((s, f) => s + f.area, 0)).toBeCloseTo(0.09, 6)
    }
    expect(severGeometry(THREE, box, new THREE.Plane(new THREE.Vector3(0, 1, 0), -1)).kind).toBe('whole')
    expect(severGeometry(THREE, box, new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.1)).kind).toBe('gone')
  })

  it('the solids a builder listed are cut as the drawing is: a stretch across the plane ends at it, one past it goes, one short of it stays', () => {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3)
    const solids = severSolids(THREE, [
      { center: [0, 0.45, 0], half: [0.15, 0.45, 0.15], rotation: [0, 0, 0, 1] },
      { center: [0, 0.87, 0], half: [0.16, 0.03, 0.16], rotation: [0, 0, 0, 1] },
      { center: [0.3, 0.1, 0], half: [0.05, 0.1, 0.05], rotation: [0, 0, 0, 1] },
    ], plane)
    expect(solids).toHaveLength(2)
    expect(solids[0]!.center[1]).toBeCloseTo(0.15, 9)
    expect(solids[0]!.half[1]).toBeCloseTo(0.15, 9)
    expect(solids[1]!.center).toEqual([0.3, 0.1, 0])
  })
})
