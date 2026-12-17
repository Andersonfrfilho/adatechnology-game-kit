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

  it('opens a block a charge blew out of the face as it opens a block gone with no crater: the scab of its outer face alone is no round that went through', () => {
    const r = 0.155
    const holes = [block(0, 0), block(0.05 / r, 0)]
    // the scab a charge leaves round a block blown out of the face (game-destruction-three `holeTubeMesh`: a block and a half wide, a third of the wall deep)
    const blown = holes.map((h, i) => ({ angle: h.angle, y: 0, radius: 0.075, depth: TUBE.wall * 0.35, face: 1 as const, seed: 0.3 + i * 0.2 }))
    const opened = (g: THREE.BufferGeometry): number => {
      let n = 0
      for (let a = -0.03 / r; a <= 0.08 / r; a += 0.004 / r) for (let y = -0.024; y <= 0.024; y += 0.004) if (openAt(g, a, y)) n++
      return n
    }
    const bare = opened(tubeGeometry(THREE, TUBE, { holes }))
    expect(bare).toBeGreaterThan(0)
    expect(opened(tubeGeometry(THREE, TUBE, { holes, craters: blown }))).toBeGreaterThanOrEqual(bare)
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
  // 30 rifle rounds within ±8 cm of one point: the world knocks out a patch three blocks wide and two high (15 by 10 cm, -7.5 to 7.5 cm across, -2.5 to 7.5 cm up).
  // The opening lies inside those blocks (CLAUDE.md §12, the test below); its edge is where the entry's cone and the exit's scab meet through the wall, so inside
  // the blocks it wanders with the aggregate: it neither runs along their rows and columns nor is their rectangle.
  const PATCH_R = 0.155
  const patch = (): ReturnType<typeof block>[] => [-1, 0, 1].flatMap((i) => [block((i * 0.05) / PATCH_R, 0), block((i * 0.05) / PATCH_R, 0.05)])

  /**
   * How far in from the edge of the blocks gone the opening ends, out from the middle of the patch (2.5 cm up), at each point 2.5 cm and more from its corners (the
   * blocks' blur rounds 2 cm of each corner, torn or not), off the seam of two sides at its middle: along the rows (up to the top, down to the bottom) or along the
   * columns (out to either side). The rectangle of the blocks is their edge moved in evenly, give or take the grain of its blur (6 mm at most).
   */
  const insets = (g: THREE.BufferGeometry, along: 'rows' | 'columns'): number[] => {
    const out: number[] = []
    for (let t = -0.0475; t <= 0.0475 + 1e-9; t += 0.005) {
      for (const dir of [1, -1] as const) {
        if (along === 'rows') {
          let y = 0.025
          while (Math.abs(y - 0.025) < 0.1 && openAt(g, t / PATCH_R, y)) y += dir * 0.001
          out.push(0.05 - dir * (y - 0.025))
        } else if (Math.abs(t) <= 0.025 + 1e-9) {
          let x = 0
          while (x < 0.12 && openAt(g, (dir * x) / PATCH_R, 0.025 + t)) x += 0.001
          out.push(0.075 - x)
        }
      }
    }
    return out
  }

  it('has a torn edge inside the blocks gone, not their rows: its top and bottom wander up and down along them, never past them', () => {
    const inset = insets(tubeGeometry(THREE, TUBE, { holes: patch() }), 'rows')
    expect(Math.min(...inset), 'open past the top or bottom row of the blocks gone').toBeGreaterThanOrEqual(-0.001)
    expect(Math.max(...inset), 'shut through the middle of the patch').toBeLessThan(0.045)
    // torn by the cones, the edge lies in from the rows by more than a centimetre more in places than in others; the rectangle's runs level along them
    expect(Math.max(...inset) - Math.min(...inset), 'the top and bottom of the opening run level along the rows').toBeGreaterThan(0.01)
  })

  it('a breach through the wall is a torn hole inside its blocks, not their rectangle: its sides wander as its top does, never past the columns', () => {
    const inset = insets(tubeGeometry(THREE, TUBE, { holes: patch() }), 'columns')
    expect(Math.min(...inset), 'open past the side columns of the blocks gone').toBeGreaterThanOrEqual(-0.001)
    expect(Math.max(...inset), 'shut through the middle of the patch').toBeLessThan(0.07)
    expect(Math.max(...inset) - Math.min(...inset), 'the sides of the opening run straight up the columns').toBeGreaterThan(0.01)
  })

  it('is open only where the world took blocks out (CLAUDE.md §12): its torn edge runs into the breach, never past it where the concrete still stops a round', () => {
    const r = 0.155
    const outer = (y: number): number => TUBE.radiusBottom + ((TUBE.radiusTop - TUBE.radiusBottom) * (y + TUBE.height / 2)) / TUBE.height
    const breaches = [
      [-1, 0, 1].flatMap((i) => [block((i * 0.05) / r, 0), block((i * 0.05) / r, 0.05)]),
      [block(0, 0)],
      [block(0, 0), block(0.05 / r, 0), block(0, 0.05)],
    ]
    for (const holes of breaches) {
      const g = tubeGeometry(THREE, TUBE, { holes })
      // a look out through the wall at (a, y) that passes it must pass where a block went: the middle of the wall at that angle inside one of them (a mm for the ray)
      const past: string[] = []
      for (let a = -0.15 / r; a <= 0.15 / r; a += 0.003 / r) {
        for (let y = -0.06; y <= 0.11; y += 0.003) {
          if (!openAt(g, a, y)) continue
          const rm = outer(y) - TUBE.wall / 2
          const gone = holes.some((hole) => Math.abs(a - hole.angle) * rm <= hole.width / 2 + 0.001 && y >= hole.y0 - 0.001 && y <= hole.y1 + 0.001)
          if (!gone) past.push(`${(a * rm * 100).toFixed(1)} cm across, ${(y * 100).toFixed(1)} cm up`)
        }
      }
      expect(past, `open where the concrete still stands (${holes.length} blocks gone)`).toEqual([])
    }
  }, 60000)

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
