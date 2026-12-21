import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { tubeArrays, tubeArraysNear } from '../src'
import type { TubeArrays, TubeGaps, TubeShape } from '../src'
import { burstGaps, POLES, seeded } from './fixtures/tube-gaps'
import { rayAt, raysOf } from './fixtures/tube-rays'

/** A geometry of a tube's arrays as game-shapes-three's `tubeGeometryOf` makes it: the arrays as they are, moved by the tube's `offset`. */
const geometryOf = (arrays: TubeArrays, tube: TubeShape): THREE.BufferGeometry => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(arrays.positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(arrays.normals, 3))
  geometry.setIndex(new THREE.BufferAttribute(arrays.index, 1))
  if ((tube.offset ?? 0) !== 0) geometry.translate(0, tube.offset!, 0)
  return geometry
}

/** The pole as a scene places it: turned and moved, its material the street's (front faces only). */
const placed = (geometry: THREE.BufferGeometry): THREE.Mesh => {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial())
  mesh.position.set(3.1, 0.6, -2.4)
  mesh.rotation.set(0.05, 0.7, -0.03)
  mesh.updateMatrixWorld(true)
  return mesh
}

interface Met {
  readonly distance: number
  readonly point: readonly number[]
  readonly normal: readonly number[]
}

/** The first face a ray meets on the drawn tube: where, how far, and that face's normal (as three.js gives them). */
const first = (mesh: THREE.Mesh, ray: THREE.Raycaster): Met | null => {
  const hit = ray.intersectObject(mesh, false)[0]
  return hit?.face ? { distance: hit.distance, point: hit.point.toArray(), normal: hit.face.normal.toArray() } : null
}

/** The same ray on the triangles of the tube it may meet (`tubeArraysNear` of the ray's segment in the tube's frame), nothing else of the tube drawn. */
const firstNear = (mesh: THREE.Mesh, tube: TubeShape, gaps: TubeGaps, ray: THREE.Raycaster): { met: Met | null; triangles: number } => {
  const inverse = mesh.matrixWorld.clone().invert()
  const from = ray.ray.origin.clone().applyMatrix4(inverse)
  const to = ray.ray.direction.clone().multiplyScalar(ray.far).add(ray.ray.origin).applyMatrix4(inverse)
  const arrays = tubeArraysNear(tube, gaps, [from.x, from.y, from.z], [to.x, to.y, to.z])
  const geometry = geometryOf(arrays, tube)
  // (the whole tube's bounds are not known here: none that would turn a ray away)
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity)
  const near = new THREE.Mesh(geometry, mesh.material)
  near.matrixAutoUpdate = false
  near.matrixWorld.copy(mesh.matrixWorld)
  return { met: first(near, ray), triangles: arrays.index.length / 3 }
}

/** The triangles of a tube's arrays in their order, each its three corners as the drawing has them (float32, bit for bit). */
const trianglesOf = (arrays: TubeArrays): string[] => {
  const out: string[] = []
  for (let t = 0; t < arrays.index.length; t += 3) {
    const corners: number[] = []
    for (let c = 0; c < 3; c++) for (let axis = 0; axis < 3; axis++) corners.push(arrays.positions[arrays.index[t + c]! * 3 + axis]!)
    out.push(corners.join(','))
  }
  return out
}

/** Exactly the same: every number the same double (or both no hit). */
const identical = (a: Met | null, b: Met | null): boolean =>
  a === b || (!!a && !!b && Object.is(a.distance, b.distance) && a.point.every((v, i) => Object.is(v, b.point[i])) && a.normal.every((v, i) => Object.is(v, b.normal[i])))

describe('a tube read near a ray (tubeArraysNear): the faces the drawn tube has, bit for bit', () => {
  // (in groups of seeds, so no one test holds the worker past its time)
  for (const seeds of [[1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12], [13, 14, 15]]) {
    it(`meets every ray where the drawn tube meets it, at the same point with the same face (bursts of 1 to 60 rounds, seeds ${seeds.join(', ')})`, () => {
      let rays = 0, hits = 0, nearTriangles = 0, wholeTriangles = 0
      for (const seed of seeds) {
        const tube = POLES[seed % POLES.length]!
        const gaps = burstGaps(seed, tube, [1, 4, 12, 30, 60][seed % 5]!)
        const whole = tubeArrays(tube, gaps)
        const mesh = placed(geometryOf(whole, tube))
        for (const ray of raysOf(mesh, tube, gaps, seed, 200)) {
          const drawn = first(mesh, ray)
          const near = firstNear(mesh, tube, gaps, ray)
          expect(identical(near.met, drawn), `seed ${seed}, ray ${rays}: ${JSON.stringify(near.met)} against ${JSON.stringify(drawn)}`).toBe(true)
          rays++
          if (drawn) hits++
          nearTriangles += near.triangles
          wholeTriangles += whole.index.length / 3
        }
      }
      // (most rays meet the tube, and what is read for each is a small share of the tube drawn)
      expect(hits / rays).toBeGreaterThan(0.6)
      expect(nearTriangles / wholeTriangles).toBeLessThan(0.2)
    }, 300_000)
  }

  it('lays every triangle it reads as the drawn tube lays it, in its order, where the flakes of the two faces meet through the wall and stop being flats', () => {
    // (seeds whose drawing has a flat the pass over the triangles turns rough, where the two faces' flats would meet: the rarest branch of the stretch)
    for (const seed of [8, 47, 53, 57, 62]) {
      const tube = POLES[seed % POLES.length]!
      const gaps = burstGaps(seed, tube, [1, 4, 12, 30, 60][seed % 5]!)
      const whole = trianglesOf(tubeArrays(tube, gaps))
      const at = new Map<string, number[]>()
      whole.forEach((key, i) => (at.get(key) ?? at.set(key, []).get(key)!).push(i))
      const off = tube.offset ?? 0
      const r = Math.max(tube.radiusTop, tube.radiusBottom)
      // a segment straight through the pole at every crater: what it reads is a run of the drawing's own triangles, none of its own, none out of order
      for (const c of gaps.craters ?? []) {
        const dir = [Math.sin(c.angle), Math.cos(c.angle)] as const
        const near = trianglesOf(tubeArraysNear(tube, gaps, [dir[0] * 3 * r, c.y + off, dir[1] * 3 * r], [-dir[0] * 3 * r, c.y + off, -dir[1] * 3 * r]))
        let last = -1
        for (const key of near) {
          const next = (at.get(key) ?? []).find((i) => i > last)
          expect(next, `seed ${seed}: a triangle read near the crater at ${c.angle.toFixed(3)}, ${c.y.toFixed(3)} is not the drawing's next one`).toBeDefined()
          last = next!
        }
      }
    }
  }, 300_000)

  it('with a reach, lays every triangle of the drawing with a point within it of where a mark is laid round a crater, in its order (the face under the mark)', () => {
    for (const seed of [3, 8, 21, 47, 60]) {
      const tube = POLES[seed % POLES.length]!
      const gaps = burstGaps(seed, tube, [1, 4, 12, 30, 60][seed % 5]!)
      const whole = tubeArrays(tube, gaps)
      const keys = trianglesOf(whole)
      const at = new Map<string, number[]>()
      keys.forEach((key, i) => (at.get(key) ?? at.set(key, []).get(key)!).push(i))
      const off = tube.offset ?? 0
      const rnd = seeded(seed * 7 + 1)
      for (const c of gaps.craters ?? []) {
        // a mark 1 to 4 cm round laid on the outer face a few centimetres from the crater, read as `conformed` reads it: its radius and a probe of 2 cm
        const angle = c.angle + (rnd() - 0.5) * 0.4
        const y = c.y + (rnd() - 0.5) * 0.08
        const r = tube.radiusBottom + ((tube.radiusTop - tube.radiusBottom) * (y + tube.height / 2)) / tube.height
        const centre = [Math.sin(angle) * r, y, Math.cos(angle) * r] as const
        const normal = [Math.sin(angle), 0, Math.cos(angle)] as const
        const reach = 0.01 + rnd() * 0.03 + 0.02
        const read = trianglesOf(tubeArraysNear(tube, gaps, [centre[0] + normal[0] * reach, y + off, centre[2] + normal[2] * reach], [centre[0] - normal[0] * reach, y + off, centre[2] - normal[2] * reach], reach))
        let last = -1
        for (const key of read) {
          const next = (at.get(key) ?? []).find((i) => i > last)
          expect(next, `seed ${seed}: a triangle read round the mark is not the drawing's next one`).toBeDefined()
          last = next!
        }
        const near = new Set(read)
        // (what `conformed` lays the mark on: the rays it casts lie within `reach` of the mark's middle, so a triangle whose box only comes that near, its face
        // farther, is never met by one of them, read or not)
        const mark = new THREE.Vector3(centre[0], centre[1], centre[2])
        const triangle = new THREE.Triangle(), closest = new THREE.Vector3()
        for (let t = 0; t < whole.index.length; t += 3) {
          triangle.a.fromArray(whole.positions, whole.index[t]! * 3)
          triangle.b.fromArray(whole.positions, whole.index[t + 1]! * 3)
          triangle.c.fromArray(whole.positions, whole.index[t + 2]! * 3)
          if (triangle.closestPointToPoint(mark, closest).distanceTo(mark) <= reach) expect(near.has(keys[t / 3]!), `seed ${seed}: a triangle within ${reach.toFixed(3)} m of the mark at ${angle.toFixed(3)}, ${y.toFixed(3)} is not read`).toBe(true)
        }
      }
    }
  }, 300_000)

  it('reads round a mark wider than the bore less a wall only the columns near it, not the whole ring (a rifle crater on a spun pole, CLAUDE.md §15)', () => {
    // (`conformed` reads a rifle's crater as its radius plus a probe: 8 to 10 cm on the street's pole, more than the bore less the wall the stretch's points may
    // sink, ~7 cm, which once made every such read lay the whole ring of the stretch on the main thread, 17 000 to 20 000 triangles a round in the street)
    let read = 0, ring = 0
    for (const seed of [3, 8, 21, 47, 60]) {
      const tube = POLES[seed % POLES.length]!
      const gaps = burstGaps(seed, tube, [1, 4, 12, 30, 60][seed % 5]!)
      const whole = tubeArrays(tube, gaps)
      const keys = trianglesOf(whole)
      const at = new Map<string, number[]>()
      keys.forEach((key, i) => (at.get(key) ?? at.set(key, []).get(key)!).push(i))
      const off = tube.offset ?? 0
      const rnd = seeded(seed * 11 + 5)
      for (const c of gaps.craters ?? []) {
        if (c.face !== 1) continue
        const angle = c.angle + (rnd() - 0.5) * 0.2
        const y = c.y + (rnd() - 0.5) * 0.04
        const r = tube.radiusBottom + ((tube.radiusTop - tube.radiusBottom) * (y + tube.height / 2)) / tube.height
        const centre = [Math.sin(angle) * r, y, Math.cos(angle) * r] as const
        const reach = 0.08 + rnd() * 0.02
        // read as `conformed` reads it now: the ball of `reach` round the mark's middle
        const near = trianglesOf(tubeArraysNear(tube, gaps, [centre[0], y + off, centre[2]], [centre[0], y + off, centre[2]], reach))
        // the drawing's own triangles in its order, every one with a point within reach of the mark among them
        let last = -1
        for (const key of near) {
          const next = (at.get(key) ?? []).find((i) => i > last)
          expect(next, `seed ${seed}: a triangle read round the mark is not the drawing's next one`).toBeDefined()
          last = next!
        }
        const got = new Set(near)
        const mark = new THREE.Vector3(centre[0], centre[1], centre[2])
        const triangle = new THREE.Triangle(), closest = new THREE.Vector3()
        const corner = (k: number, v: THREE.Vector3): THREE.Vector3 => v.fromArray(whole.positions, whole.index[k]! * 3)
        for (let t = 0; t < whole.index.length; t += 3) {
          corner(t, triangle.a)
          corner(t + 1, triangle.b)
          corner(t + 2, triangle.c)
          // what the mark is laid on: a triangle with a point within reach of its middle (the rays `conformed` casts lie in that ball)
          const gap = triangle.closestPointToPoint(mark, closest).distanceTo(mark)
          if (gap <= reach) expect(got.has(keys[t / 3]!), `seed ${seed}: a triangle ${gap.toFixed(4)} m from the mark at ${angle.toFixed(3)}, ${y.toFixed(3)} (reach ${reach.toFixed(3)}) is not read`).toBe(true)
          // the ring: the drawing's triangles in the rows the read spans, all round
          const low = Math.min(triangle.a.y, triangle.b.y, triangle.c.y), high = Math.max(triangle.a.y, triangle.b.y, triangle.c.y)
          if (high >= y - reach && low <= y + reach) ring++
        }
        read += near.length
      }
    }
    expect(ring).toBeGreaterThan(0)
    // a mark's read lays the columns within its reach: well under half the ring of its rows (the whole ring before)
    expect(read / ring).toBeLessThan(0.5)
  }, 300_000)

  it('with a small reach (2 to 7 cm) read as a ball round a point, lays every triangle of the drawing with a point within it, in its order (a mark\'s one read, CLAUDE.md §15)', () => {
    let checked = 0
    for (const seed of [3, 8, 21, 47, 60]) {
      const tube = POLES[seed % POLES.length]!
      const gaps = burstGaps(seed, tube, [1, 4, 12, 30, 60][seed % 5]!)
      const whole = tubeArrays(tube, gaps)
      const keys = trianglesOf(whole)
      const at = new Map<string, number[]>()
      keys.forEach((key, i) => (at.get(key) ?? at.set(key, []).get(key)!).push(i))
      const off = tube.offset ?? 0
      const rnd = seeded(seed * 13 + 2)
      const triangle = new THREE.Triangle(), closest = new THREE.Vector3(), mark = new THREE.Vector3()
      // where a mark may be laid: on each face's wall round the craters (outer face, and the bore's) and anywhere on the outer face
      const spots: Array<readonly [number, number, number]> = []
      for (const c of gaps.craters ?? []) spots.push([c.angle + (rnd() - 0.5) * 0.3, c.y + (rnd() - 0.5) * 0.06, c.face === 1 ? 0 : tube.wall])
      for (let k = 0; k < 6; k++) spots.push([rnd() * Math.PI * 2, (rnd() - 0.5) * tube.height * 0.9, 0])
      for (const [angle, y, sunk] of spots) {
        const r = tube.radiusBottom + ((tube.radiusTop - tube.radiusBottom) * (y + tube.height / 2)) / tube.height - sunk
        const centre = [Math.sin(angle) * r, y, Math.cos(angle) * r] as const
        const reach = 0.02 + rnd() * 0.05
        const read = trianglesOf(tubeArraysNear(tube, gaps, [centre[0], y + off, centre[2]], [centre[0], y + off, centre[2]], reach))
        let last = -1
        for (const key of read) {
          const next = (at.get(key) ?? []).find((i) => i > last)
          expect(next, `seed ${seed}: a triangle read round the point is not the drawing's next one`).toBeDefined()
          last = next!
        }
        const got = new Set(read)
        mark.set(centre[0], centre[1], centre[2])
        for (let t = 0; t < whole.index.length; t += 3) {
          triangle.a.fromArray(whole.positions, whole.index[t]! * 3)
          triangle.b.fromArray(whole.positions, whole.index[t + 1]! * 3)
          triangle.c.fromArray(whole.positions, whole.index[t + 2]! * 3)
          const gap = triangle.closestPointToPoint(mark, closest).distanceTo(mark)
          if (gap > reach) continue
          checked++
          expect(got.has(keys[t / 3]!), `seed ${seed}: a triangle ${gap.toFixed(4)} m from the point at ${angle.toFixed(3)}, ${y.toFixed(3)} (reach ${reach.toFixed(3)}) is not read`).toBe(true)
        }
      }
    }
    expect(checked).toBeGreaterThan(0)
  }, 300_000)

  it('meets the same faces through a breach (blocks gone, the bore showing), on a stump cut off a pole and by its ends', () => {
    const tube = POLES[2]!
    const gaps: TubeGaps = {
      holes: [{ angle: 0, width: 0.052, y0: 0.07, y1: 0.12 }, { angle: 0.3, width: 0.06, y0: 0.32, y1: 0.35 }],
      craters: [
        { angle: 0, y: 0.095, radius: 0.017, depth: 0.021, face: 1, seed: 0.11, caliber: 0.0076, penetration: 0.05 },
        { angle: 0.01, y: 0.1, radius: 0.031, depth: 0.03, face: -1, seed: 0.52, exit: true },
        { angle: 0.3, y: 0.335, radius: 0.09, depth: 0.0175, face: 1, seed: 0.4, exit: true },
        { angle: 2.9, y: -0.33, radius: 0.017, depth: 0.021, face: 1, seed: 0.7, caliber: 0.0076, penetration: 0.02 },
      ],
    }
    const mesh = placed(geometryOf(tubeArrays(tube, gaps), tube))
    const off = tube.offset ?? 0
    const rays: THREE.Raycaster[] = []
    // through the middle of each breach, straight and slanted; along the top and the foot of the stump; grazing the outer face
    for (const [a, y] of [[0, 0.095], [0.3, 0.335], [2.9, -0.33]] as const) {
      for (let s = -4; s <= 4; s++) {
        const at = new THREE.Vector3(Math.sin(a) * 0.16, y + off + s * 0.004, Math.cos(a) * 0.16)
        rays.push(rayAt(mesh, new THREE.Vector3(Math.sin(a + s * 0.05) * 4, y + off + s * 0.1, Math.cos(a + s * 0.05) * 4), at))
      }
    }
    for (let s = 0; s < 32; s++) {
      const a = (s / 32) * Math.PI * 2
      rays.push(rayAt(mesh, new THREE.Vector3(Math.sin(a) * 0.185, 0.35 + off + 1, Math.cos(a) * 0.185), new THREE.Vector3(Math.sin(a) * 0.185, 0.3 + off, Math.cos(a) * 0.185)))
      rays.push(rayAt(mesh, new THREE.Vector3(Math.sin(a) * 2, -0.35 + off, Math.cos(a) * 2), new THREE.Vector3(Math.sin(a + 0.1) * 0.18, -0.35 + off, Math.cos(a + 0.1) * 0.18)))
      rays.push(rayAt(mesh, new THREE.Vector3(Math.sin(a) * 2, 0.1 + off, Math.cos(a) * 2 + 0.189), new THREE.Vector3(0, 0.1 + off, 0.189)))
    }
    let hits = 0
    rays.forEach((ray, i) => {
      const drawn = first(mesh, ray)
      if (drawn) hits++
      expect(identical(firstNear(mesh, tube, gaps, ray).met, drawn), `ray ${i}`).toBe(true)
    })
    expect(hits).toBeGreaterThan(rays.length / 2)
  }, 120_000)

  it('reads a plain tube whole: nothing broken, every band and end as drawn', () => {
    const tube = POLES[0]!
    const mesh = placed(geometryOf(tubeArrays(tube), tube))
    for (const ray of raysOf(mesh, tube, {}, 99, 100)) expect(identical(firstNear(mesh, tube, {}, ray).met, first(mesh, ray))).toBe(true)
  })
})
