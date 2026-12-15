import { applyStencil, catmullClarkLimit, catmullClarkStep } from '@adatechnology/game-shapes'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { cageFaces } from '../src/mannequin/pelvis-topology'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'
import { namedMesh, posedAt } from './helpers/lower-trunk-profile'

/**
 * The lower trunk's rest cage is a surface that does not cross itself (spec 027, boneco/LEIA.md round 12). Every way of posing the skin from the cage (posing the cage and subdividing it,
 * arquitetura-pele-quadril.md) inherits what the rest cage does, so on the 9 bodies of the row, at rest:
 * - the cage subdivided twice (Catmull-Clark, the levels the skin is built from) and its limit surface have no two triangles that cross (an edge of one through the other);
 * - no cage quad is folded: split along either diagonal, its two triangles face less than a quarter turn apart.
 * On 49063763f the thighs' cage rings crossed the midplane where the thighs touch (x -0.24 to -0.45 cm) and the saddle's middle vertex sat 2.8 to 3.8 cm under the crotch-ring vertices it
 * joins: 5 to 85 crossing pairs at level 2 and 6 to 73 on the limit surface in 7 bodies, and the 8 saddle quads folded 98 to 167 degrees in all 9.
 */
const QUARTER_TURN = 90

const trianglesOf = (quads: ArrayLike<number>): [number, number, number][] => {
  const out: [number, number, number][] = []
  for (let q = 0; q < quads.length; q += 4) out.push([quads[q]!, quads[q + 1]!, quads[q + 2]!], [quads[q]!, quads[q + 2]!, quads[q + 3]!])
  return out
}

/** Pairs of triangles that share no vertex and cross (an edge of one goes through the other). */
const crossings = (positions: ArrayLike<number>, triangles: readonly [number, number, number][]): number => {
  const point = (v: number): THREE.Vector3 => new THREE.Vector3(positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!)
  const boxes = triangles.map((t) => new THREE.Box3().setFromPoints(t.map(point)))
  const order = triangles.map((_, i) => i).sort((a, b) => boxes[a]!.min.x - boxes[b]!.min.x)
  const ray = new THREE.Ray()
  const hit = new THREE.Vector3()
  const through = (from: number, to: number, t: readonly [number, number, number]): boolean => {
    const a = point(from)
    const length = a.distanceTo(point(to))
    if (length < 1e-9) return false
    ray.set(a, point(to).sub(a).normalize())
    return ray.intersectTriangle(point(t[0]), point(t[1]), point(t[2]), false, hit) !== null && a.distanceTo(hit) < length - 1e-7 && a.distanceTo(hit) > 1e-7
  }
  let count = 0
  for (let i = 0; i < order.length; i++) {
    const s = triangles[order[i]!]!
    for (let j = i + 1; j < order.length; j++) {
      if (boxes[order[j]!]!.min.x > boxes[order[i]!]!.max.x) break
      if (!boxes[order[i]!]!.intersectsBox(boxes[order[j]!]!)) continue
      const t = triangles[order[j]!]!
      if (s.some((v) => t.includes(v))) continue
      if ([0, 1, 2].some((k) => through(s[k]!, s[(k + 1) % 3]!, t) || through(t[k]!, t[(k + 1) % 3]!, s))) count++
    }
  }
  return count
}

/** The cage quads whose two triangles, split along either diagonal, face more than a quarter turn apart (with that angle, degrees). */
const foldedQuads = (cage: ArrayLike<number>, quads: ArrayLike<number>): string[] => {
  const point = (v: number): THREE.Vector3 => new THREE.Vector3(cage[v * 3]!, cage[v * 3 + 1]!, cage[v * 3 + 2]!)
  const normal = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): THREE.Vector3 => b.clone().sub(a).cross(c.clone().sub(a)).normalize()
  const folded: string[] = []
  for (let q = 0; q < quads.length; q += 4) {
    const [a, b, c, d] = [0, 1, 2, 3].map((k) => point(quads[q + k]!)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
    const worst = Math.min(normal(a, b, c).dot(normal(a, c, d)), normal(a, b, d).dot(normal(b, c, d)))
    const angle = (Math.acos(Math.max(-1, Math.min(1, worst))) * 180) / Math.PI
    if (angle > QUARTER_TURN) folded.push(`quad ${q / 4} (${Array.from(quads).slice(q, q + 4).join(', ')}) ${angle.toFixed(0)} degrees`)
  }
  return folded
}

describe('lower trunk: the rest cage does not cross itself', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('subdivides to a surface and a limit surface with no crossing and has no folded quad, for "%s"', (id, body) => {
    const { mannequin } = posedAt(body)
    const { cage, cageRows } = namedMesh(mannequin, 'skin:pelvis').userData.lowerTrunk as { cage: Float64Array; cageRows: readonly [number, number] }
    const faces = cageFaces(cageRows[0], cageRows[1])
    const first = catmullClarkStep(faces.quads, faces.count)
    const second = catmullClarkStep(first.quads, first.count)
    const level2 = applyStencil(second.stencil, applyStencil(first.stencil, cage))
    const triangles = trianglesOf(second.quads)
    expect(crossings(level2, triangles), `${id}: crossing triangle pairs of the cage subdivided twice`).toBe(0)
    expect(crossings(catmullClarkLimit(second.quads, second.count, level2).positions, triangles), `${id}: crossing triangle pairs of the limit surface`).toBe(0)
    expect(foldedQuads(cage, faces.quads), `${id}: folded cage quads`).toEqual([])
    mannequin.dispose()
  })
})
