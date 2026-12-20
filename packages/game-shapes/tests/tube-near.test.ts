import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { tubeArrays, tubeArraysNear } from '../src'
import type { TubeArrays, TubeGaps, TubeShape } from '../src'
import { burstGaps, POLES, seeded } from './fixtures/tube-gaps'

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

/** A ray in the world at a tube-frame point `at` (aimed from `from`, both tube frame), with the reach a round gives it. */
const rayAt = (mesh: THREE.Mesh, from: THREE.Vector3, at: THREE.Vector3, far = 12): THREE.Raycaster => {
  const o = from.clone().applyMatrix4(mesh.matrixWorld)
  const d = at.clone().applyMatrix4(mesh.matrixWorld).sub(o).normalize()
  return new THREE.Raycaster(o, d, 0, far)
}

/**
 * The rays a sample is tried with: from all round the pole at the burst's craters and holes (and through them), at random over the pole, from the bore out, from above
 * onto the top, and on the lines of the drawing (the heights of the fine rows and the turns of the sides), where two triangles share an edge.
 */
const raysOf = (mesh: THREE.Mesh, tube: TubeShape, gaps: TubeGaps, seed: number, count: number): THREE.Raycaster[] => {
  const rnd = seeded(seed * 7919)
  const off = tube.offset ?? 0
  const { height: h } = tube
  const r = Math.max(tube.radiusTop, tube.radiusBottom)
  const onWall = (a: number, y: number, radius: number): THREE.Vector3 => new THREE.Vector3(Math.sin(a) * radius, y + off, Math.cos(a) * radius)
  const rays: THREE.Raycaster[] = []
  const targets = [...(gaps.craters ?? []).map((c) => [c.angle, c.y] as const), ...(gaps.holes ?? []).map((o) => [o.angle, (o.y0 + o.y1) / 2] as const)]
  for (let i = 0; i < count; i++) {
    const pick = rnd()
    if (pick < 0.55 && targets.length > 0) {
      // at a crater or a hole, from the street, a little off its middle
      const [a, y] = targets[Math.floor(rnd() * targets.length)]!
      const at = onWall(a + (rnd() - 0.5) * 0.15, y + (rnd() - 0.5) * 0.04, r - tube.wall / 2)
      const from = onWall(a + (rnd() - 0.5) * 1.2, y + (rnd() - 0.5) * 0.6, 3 + rnd() * 4)
      rays.push(rayAt(mesh, from, at))
    } else if (pick < 0.75) {
      const a = rnd() * Math.PI * 2, y = (rnd() - 0.5) * h
      rays.push(rayAt(mesh, onWall(a + (rnd() - 0.5), y + (rnd() - 0.5), 4), onWall(a, y, r * rnd())))
    } else if (pick < 0.85) {
      // from inside the bore out through the wall (a round's exit read back from where it came out)
      const a = rnd() * Math.PI * 2, y = targets.length > 0 ? targets[Math.floor(rnd() * targets.length)]![1] : (rnd() - 0.5) * h
      rays.push(rayAt(mesh, onWall(a + Math.PI, y, (r - tube.wall) * 0.5), onWall(a, y + (rnd() - 0.5) * 0.02, r), 1))
    } else if (pick < 0.93) {
      // from above, onto the top ring and down into the bore
      const a = rnd() * Math.PI * 2
      rays.push(rayAt(mesh, onWall(a, h / 2 + 2, rnd() * r), onWall(a + (rnd() - 0.5) * 0.4, h / 2 - rnd() * 0.2, r - tube.wall * rnd())))
    } else {
      // on an edge of the drawing: a side's turn and a fine row's height (8 mm rows from the stretch's foot), straight in
      const k = Math.floor(rnd() * tube.segments)
      const a = (k / tube.segments) * Math.PI * 2
      const y = targets.length > 0 ? targets[0]![1] + Math.round((rnd() - 0.5) * 6) * 0.008 : 0
      rays.push(rayAt(mesh, onWall(a, y, 5), onWall(a, y, 0)))
    }
  }
  return rays
}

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
