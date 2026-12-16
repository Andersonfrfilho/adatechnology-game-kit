import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { coincidentFacesOf, tubeGeometry, tubeOf } from '../src'

/** A stretch of a spun concrete pole: 19 to 17 cm of outer radius, 5 cm of wall, 16 sides. */
const TUBE = { radiusTop: 0.17, radiusBottom: 0.19, height: 1.2, segments: 16, wall: 0.05 }

/** The triangles of a geometry: their centres and the normals of their first corners. */
const triangles = (geometry: THREE.BufferGeometry): Array<{ centre: THREE.Vector3; normal: THREE.Vector3 }> => {
  const flat = geometry.toNonIndexed()
  const position = flat.getAttribute('position')
  const normal = flat.getAttribute('normal')
  const out: Array<{ centre: THREE.Vector3; normal: THREE.Vector3 }> = []
  for (let i = 0; i + 2 < position.count; i += 3) {
    const centre = new THREE.Vector3()
    for (let k = 0; k < 3; k++) centre.add(new THREE.Vector3().fromBufferAttribute(position, i + k))
    out.push({ centre: centre.divideScalar(3), normal: new THREE.Vector3().fromBufferAttribute(normal, i) })
  }
  return out
}

/** Where a look along -z at `[x, y]` from the front first meets the tube, or null. */
const firstZ = (geometry: THREE.BufferGeometry, x: number, y: number): number | null =>
  new THREE.Raycaster(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1)).intersectObject(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()), false)[0]?.point.z ?? null

/** Where a look from the axis outward at the angle `a` (from +z towards +x) and the height `y` first meets the tube, as a distance from the axis; null when it sees out. */
const fromAxis = (geometry: THREE.BufferGeometry, a: number, y: number): number | null => {
  const hit = new THREE.Raycaster(new THREE.Vector3(0, y, 0), new THREE.Vector3(Math.sin(a), 0, Math.cos(a))).intersectObject(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), false)
  return hit[0] ? Math.hypot(hit[0].point.x, hit[0].point.z) : null
}

/** Whether the wall is open at the angle `a` and height `y`: a look from the axis out passes it. */
const openAt = (geometry: THREE.BufferGeometry, a: number, y: number): boolean => fromAxis(geometry, a, y) === null

/** A block of 5 cm the world knocked out of the wall at the angle `a` and height `y`. */
const block = (a: number, y: number) => ({ angle: a, width: 0.05, y0: y - 0.025, y1: y + 0.025 })

describe('a tube whose wall is broken', () => {
  it('keeps what it was built from, so it can be built again with one more break; whole, it is the plain tube', () => {
    const whole = tubeGeometry(THREE, TUBE)
    expect(tubeOf(whole)?.gaps).toBeUndefined()
    const holed = tubeGeometry(THREE, TUBE, { holes: [block(0, 0)], craters: [{ angle: 1, y: 0.2, radius: 0.03, depth: 0.02, face: 1, seed: 0.3 }] })
    expect(tubeOf(holed)?.gaps?.holes).toHaveLength(1)
    expect(tubeOf(holed)?.gaps?.craters).toHaveLength(1)
    // away from the breaks the wall is the plain one
    expect(firstZ(holed, 0, -0.45)).toBeCloseTo(firstZ(whole, 0, -0.45)!, 5)
  })

  it('opens the wall where a block went, with an edge rounded at its corners: not the block\'s square', () => {
    const g = tubeGeometry(THREE, TUBE, { holes: [block(0, 0)] })
    const r = 0.18 - 0.025
    // open in the middle of the block, shut a block's width away
    expect(openAt(g, 0, 0)).toBe(true)
    expect(openAt(g, 0.06 / r, 0)).toBe(false)
    expect(openAt(g, 0, 0.06)).toBe(false)
    // the corners of the block stay wall: the hole is round, the old drawing opened the whole square
    expect(openAt(g, 0.022 / r, 0.022)).toBe(false)
    expect(openAt(g, -0.022 / r, -0.022)).toBe(false)
  })

  it('merges the blocks gone side by side into one hole, with no wall left between them', () => {
    const g = tubeGeometry(THREE, TUBE, { holes: [block(0, 0), block(0.05 / 0.155, 0), block(0, 0.05), block(0.05 / 0.155, 0.05)] })
    // the corner the four blocks share is open
    expect(openAt(g, 0.025 / 0.155, 0.025)).toBe(true)
  })

  it('sinks a round\'s crater in the face it went in by, round and ragged, deepest in the middle, without going through', () => {
    const crater = { angle: 0, y: 0, radius: 0.03, depth: 0.02, face: 1 as const, seed: 0.42 }
    const g = tubeGeometry(THREE, TUBE, { craters: [crater] })
    const whole = tubeGeometry(THREE, TUBE)
    const outer = firstZ(whole, 0, 0)!
    const middle = firstZ(g, 0, 0)!
    expect(middle).toBeLessThan(outer - 0.015)
    expect(middle).toBeGreaterThan(outer - 0.05)
    expect(openAt(g, 0, 0)).toBe(false)
    // the edge is ragged: how far it reaches differs with the bearing from its middle
    const reach = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
      const phi = (k / 8) * Math.PI * 2
      let r = 0
      while (r < 0.06 && firstZ(whole, Math.cos(phi) * r, Math.sin(phi) * r)! - firstZ(g, Math.cos(phi) * r, Math.sin(phi) * r)! > 0.0015) r += 0.001
      return r
    })
    expect(Math.max(...reach) - Math.min(...reach)).toBeGreaterThan(0.004)
    expect(Math.max(...reach)).toBeLessThan(0.05)
  })

  it('opens the wall where a round\'s entry crater meets the scab of its exit from the bore', () => {
    const g = tubeGeometry(THREE, TUBE, { craters: [{ angle: 0, y: 0, radius: 0.026, depth: 0.021, face: 1, seed: 0.1 }, { angle: 0, y: 0, radius: 0.047, depth: 0.03, face: -1, seed: 0.7 }] })
    expect(openAt(g, 0, 0)).toBe(true)
    // the scab is wider than the crater: inside, past the crater's edge, the face of the bore is sunk
    const inner = fromAxis(g, 0.035 / 0.13, 0)!
    expect(inner).toBeGreaterThan(0.13 + 0.003)
  })

  it('has no two faces on one plane (CLAUDE.md §13), broken or whole', () => {
    const g = tubeGeometry(THREE, TUBE, { holes: [block(0, 0), block(0.3, 0.05)], craters: [{ angle: 0.1, y: 0.02, radius: 0.03, depth: 0.02, face: 1, seed: 0.5 }, { angle: Math.PI, y: 0, radius: 0.05, depth: 0.03, face: -1, seed: 0.2 }] })
    expect(coincidentFacesOf(new THREE.Mesh(g, new THREE.MeshBasicMaterial()) as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
    expect(triangles(g).every((t) => Number.isFinite(t.normal.x) && t.normal.lengthSq() > 0.5)).toBe(true)
  })
})

describe('the broken stretch, shaded', () => {
  it('away from what broke it, its outer face shades as the plain wall: every normal points out, round, not into the bore (no band of another tone)', () => {
    const g = tubeGeometry(THREE, TUBE, { holes: [{ angle: 0, width: 0.05, y0: -0.02, y1: 0.03 }] })
    const pos = g.getAttribute('position'), nrm = g.getAttribute('normal')
    const outerAt = (y: number): number => 0.18 - (y / TUBE.height) * 0.02
    let seen = 0
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
      const r = Math.hypot(x, z)
      // the outer face, round from the hole, off the ends
      if (Math.abs(Math.atan2(x, z)) < 1.2 || r < outerAt(y) * 0.95 || Math.abs(y) > TUBE.height / 2 - 0.01) continue
      seen++
      expect((nrm.getX(i) * x + nrm.getZ(i) * z) / r).toBeGreaterThan(0.98)
    }
    expect(seen).toBeGreaterThan(500)
  })
})

describe('a breach of many rounds', () => {
  it('has a torn edge, not the rows of the blocks gone: the top of a breach three blocks wide wanders up and down along it', () => {
    // 30 rifle rounds within ±8 cm of one point: the world knocks out a patch three blocks wide and two high (15 by 10 cm)
    const r = 0.155
    const holes = [-1, 0, 1].flatMap((i) => [block((i * 0.05) / r, 0), block((i * 0.05) / r, 0.05)])
    const g = tubeGeometry(THREE, TUBE, { holes })
    const tops: number[] = []
    for (let a = -0.06; a <= 0.06 + 1e-9; a += 0.01) {
      let y = 0
      while (y < 0.12 && openAt(g, a / r, y)) y += 0.002
      tops.push(y)
    }
    // open through the middle of the breach
    expect(Math.min(...tops)).toBeGreaterThan(0.04)
    // the old drawing's top ran level along the row (within the kernel's rounding at the ends); torn, it goes up and down by a centimetre and more
    const inner = tops.slice(2, -2)
    expect(Math.max(...inner) - Math.min(...inner)).toBeGreaterThan(0.01)
  })
  it('a breach through the wall is a torn hole, not the rectangle of its blocks: its sides wander as its top does', () => {
    // the 30 rifle rounds' patch, three blocks wide and two high (15 by 10 cm), as the street pole has it
    const r = 0.155
    const holes = [-1, 0, 1].flatMap((i) => [block((i * 0.05) / r, 0), block((i * 0.05) / r, 0.05)])
    const g = tubeGeometry(THREE, TUBE, { holes })
    // how far the opening reaches to the right at each height through it: a rectangle's side is one line
    const sides: number[] = []
    for (let y = -0.01; y <= 0.06 + 1e-9; y += 0.005) {
      let x = 0
      while (x < 0.12 && openAt(g, x / r, y)) x += 0.002
      sides.push(x)
    }
    expect(Math.min(...sides)).toBeGreaterThan(0.03)
    expect(Math.max(...sides) - Math.min(...sides), 'the side of the breach runs straight up its column').toBeGreaterThan(0.02)
  })

  it('round a breach the face is broken off in steps (relief), wider than the hole: not a smooth cone of a centimetre or two', () => {
    const r = 0.155
    const holes = [-1, 0, 1].flatMap((i) => [block((i * 0.05) / r, 0), block((i * 0.05) / r, 0.05)])
    const g = tubeGeometry(THREE, TUBE, { holes })
    const outer = (y: number): number => TUBE.radiusBottom + ((TUBE.radiusTop - TUBE.radiusBottom) * (y + TUBE.height / 2)) / TUBE.height
    // how deep the outer face is sunk under the breach, down its middle from the hole's bottom (-2.5 cm) to 10 cm under it
    const depths: number[] = []
    for (let y = -0.03; y >= -0.13; y -= 0.002) {
      const z = firstZ(g, 0, y)
      if (z !== null) depths.push(outer(y) - z)
    }
    // sunk more than a few millimetres 3 cm and more under the hole's edge (the scab is wider than the hole)
    expect(depths.slice(0, 20).filter((d) => d > 0.004).length, 'no scab round the breach').toBeGreaterThan(8)
    // in steps: flats at a few depths (4 samples or more on one level) with the face falling between them, not a smooth slope
    const flats: number[] = []
    for (let i = 0, run = 0; i + 1 < depths.length; i++) {
      run = depths[i]! > 0.002 && Math.abs(depths[i + 1]! - depths[i]!) < 0.0005 ? run + 1 : 0
      if (run === 4 && !flats.some((f) => Math.abs(f - depths[i]!) < 0.004)) flats.push(depths[i]!)
    }
    expect(flats.length, 'the scab is a smooth slope, no steps of broken concrete').toBeGreaterThanOrEqual(2)
  })
})
