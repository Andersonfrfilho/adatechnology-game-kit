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
  it('stands from where the wall is left: a gap all round at its end takes the end with it, ring and rim', () => {
    // the end a charge stripped: the blocks of the lowest 40 cm gone all round, as the world asks them (one gap a side, a row of blocks high)
    const holes = Array.from({ length: 4 }, (_, row) => Array.from({ length: 16 }, (_, k) => ({ angle: ((k + 0.5) / 16) * Math.PI * 2, width: 0.08, y0: -0.6 + row * 0.1, y1: -0.5 + row * 0.1 }))).flat()
    const low = (gaps: typeof holes): number => {
      const box = new THREE.Box3().setFromBufferAttribute(tubeGeometry(THREE, TUBE, { holes: gaps }).toNonIndexed().getAttribute('position') as THREE.BufferAttribute)
      return box.min.y
    }
    expect(low([])).toBeCloseTo(-0.6, 6)
    // (the edge left is torn into the gap by a stone or two, never the rows below it)
    expect(low(holes)).toBeGreaterThan(-0.24)
    // and the same at the top
    const top = holes.map((hole) => ({ ...hole, y0: -hole.y1, y1: -hole.y0 }))
    const box = new THREE.Box3().setFromBufferAttribute(tubeGeometry(THREE, TUBE, { holes: top }).toNonIndexed().getAttribute('position') as THREE.BufferAttribute)
    expect(box.max.y).toBeLessThan(0.24)
  })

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
    const g = tubeGeometry(THREE, TUBE, { craters: [{ angle: 0, y: 0, radius: 0.026, depth: 0.021, face: 1, seed: 0.1, caliber: 0.0076, penetration: 0.05 }, { angle: 0, y: 0, radius: 0.047, depth: 0.03, face: -1, seed: 0.7, exit: true, caliber: 0.0076 }] })
    expect(openAt(g, 0, 0)).toBe(true)
    // the scab is wider than the crater: out from the hole, the face of the bore is sunk (3 mm and more) further than the outer face is, bearing by bearing on
    // average (each edge is ragged of its own)
    const reach = (sunk: (x: number, y: number) => boolean): number => {
      let sum = 0
      for (let k = 0; k < 8; k++) {
        const phi = (k / 8) * Math.PI * 2
        let r = 0
        while (r < 0.08 && sunk(Math.cos(phi) * r, Math.sin(phi) * r)) r += 0.001
        sum += r / 8
      }
      return sum
    }
    const bore = 0.13
    const boreSunk = (x: number, y: number): boolean => {
      const d = fromAxis(g, x / bore, y)
      return d === null || d > (bore * Math.cos(Math.PI / 16)) / Math.cos((((x / bore) % (Math.PI / 8)) + Math.PI / 8) % (Math.PI / 8) - Math.PI / 16) + 0.003
    }
    const whole = tubeGeometry(THREE, TUBE)
    const outerSunk = (x: number, y: number): boolean => {
      const z = firstZ(g, x, y)
      return z === null || z < firstZ(whole, x, y)! - 0.003
    }
    expect(reach(boreSunk), `the scab's reach (outer face's ${(reach(outerSunk) * 100).toFixed(1)} cm)`).toBeGreaterThan(reach(outerSunk))
  })

  it('opens a block a charge blew out of the face as it opens a block gone with no crater: the scab of its outer face alone is no round that went through', () => {
    const r = 0.155
    const holes = [block(0, 0), block(0.05 / r, 0)]
    // the scab a charge leaves round a block blown out of the face (game-destruction-three `holeTubeMesh`: a block and a half wide, a third of the wall deep)
    const blown = holes.map((h, i) => ({ angle: h.angle, y: 0, radius: 0.075, depth: TUBE.wall * 0.35, face: 1 as const, seed: 0.3 + i * 0.2, exit: true }))
    const opened = (g: THREE.BufferGeometry): number => {
      let n = 0
      for (let a = -0.03 / r; a <= 0.08 / r; a += 0.004 / r) for (let y = -0.024; y <= 0.024; y += 0.004) if (openAt(g, a, y)) n++
      return n
    }
    const bare = opened(tubeGeometry(THREE, TUBE, { holes }))
    expect(bare).toBeGreaterThan(0)
    expect(opened(tubeGeometry(THREE, TUBE, { holes, craters: blown }))).toBeGreaterThanOrEqual(bare)
  })

  /** How deep a face is sunk at the bearing `phi` and the distance `r` from a crater's middle at the angle 0 and the height 0, the mean over eight bearings at `r`. */
  const meanSunk = (g: THREE.BufferGeometry, tube: typeof TUBE, face: 1 | -1, r: number): number => {
    const outer = (tube.radiusTop + tube.radiusBottom) / 2
    const base = face === 1 ? outer : outer - tube.wall
    let sum = 0
    for (let k = 0; k < 8; k++) {
      const phi = (k / 8) * Math.PI * 2
      const a = (Math.cos(phi) * r) / base, y = Math.sin(phi) * r
      // the side's chord at that angle, as the plain wall is drawn
      const step = (Math.PI * 2) / tube.segments
      const chord = Math.cos(step / 2) / Math.cos((((a % step) + step) % step) - step / 2)
      const ray = new THREE.Raycaster(new THREE.Vector3(0, y, 0), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)))
      const hits = ray.intersectObject(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), false).map((h) => Math.hypot(h.point.x, h.point.z))
      // the bore's face is the first the look from the axis meets, the outer face the last
      const d = face === 1 ? (hits.length ? hits[hits.length - 1]! : base - tube.wall) : (hits[0] ?? base + tube.wall)
      sum += (face === 1 ? base * chord - d : d - base * chord) / 8
    }
    return sum
  }

  it('crushes a tunnel in the middle of a round\'s crater as wide as the round and as deep as it went (modified NDRC: a crater, then a tunnel)', () => {
    // a 5 cm crater 2 cm deep, the round 3.5 cm in: in the tunnel the face is sunk as deep as the round went; a round three times wider crushes a tunnel as much wider
    const crater = (caliber: number) => ({ angle: 0, y: 0, radius: 0.05, depth: 0.02, face: 1 as const, seed: 0.42, caliber, penetration: 0.035 })
    const small = tubeGeometry(THREE, TUBE, { craters: [crater(0.0076)] })
    const wide = tubeGeometry(THREE, TUBE, { craters: [crater(0.024)] })
    // (the drawing's cells are 7 by 8 mm: a 7.62 mm tunnel lies between its points, a 24 mm one spans them)
    expect(meanSunk(wide, TUBE, 1, 0.004), 'the tunnel of a 24 mm round, 4 mm off its axis').toBeGreaterThan(0.03)
    expect(meanSunk(wide, TUBE, 1, 0.008), 'the tunnel of a 24 mm round, 8 mm off its axis').toBeGreaterThan(0.03)
    expect(meanSunk(small, TUBE, 1, 0.008), 'past the 7.62 mm tunnel, 8 mm off its axis: the crater\'s cone').toBeLessThan(0.025)
  })

  it('leaves the scab of an exit as the shear plug left it: a cone cut off at the tunnel, its side straight, not a plate as deep nearly to its rim', () => {
    // a thick wall, so its flakes (4.75 to 16 mm) step a deep scab finely: 20 cm of wall, a scab 20 cm across and 12 cm deep
    const thick = { radiusTop: 0.6, radiusBottom: 0.6, height: 1.2, segments: 24, wall: 0.2 }
    const scab = { angle: 0, y: 0, radius: 0.2, depth: 0.12, face: -1 as const, seed: 0.37, exit: true, caliber: 0.0076 }
    const g = tubeGeometry(THREE, thick, { craters: [scab] })
    const middle = meanSunk(g, thick, -1, 0.004)
    // the straight side halves the depth halfway out (its rim ragged by a sixth either way); the plate kept four fifths of it there (1 - t^2.2)
    const half = meanSunk(g, thick, -1, 0.1)
    expect(middle, 'the scab at its tunnel').toBeGreaterThan(0.1)
    expect(half / middle, `the scab halfway out, a share of its depth at the tunnel (${(half * 1000).toFixed(0)} of ${(middle * 1000).toFixed(0)} mm)`).toBeLessThan(0.65)
    expect(half / middle).toBeGreaterThan(0.3)
  })

  it('has no two faces on one plane (CLAUDE.md §13), broken or whole', () => {
    const g = tubeGeometry(THREE, TUBE, { holes: [block(0, 0), block(0.3, 0.05)], craters: [{ angle: 0.1, y: 0.02, radius: 0.03, depth: 0.02, face: 1, seed: 0.5 }, { angle: Math.PI, y: 0, radius: 0.05, depth: 0.03, face: -1, seed: 0.2, exit: true }] })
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

describe('the flakes of a sunk face', () => {
  /**
   * The edges of the flats of a broken face (the outline of each flake), on the wall's own map: `u` along the round at the middle of the wall, `v` up it. A flat
   * is a triangle whose three corners are sunk alike below the plain face (the side's flat, on its chord); its outline is the edges of it no other flat at that
   * depth shares. The plain face round the craters (sunk nothing) is left out: its outline is the seam with the plain wall.
   */
  const flakeOutline = (g: THREE.BufferGeometry): Array<{ du: number; dv: number }> => {
    const n = TUBE.segments
    const outerAt = (y: number): number => TUBE.radiusBottom + ((TUBE.radiusTop - TUBE.radiusBottom) * (y + TUBE.height / 2)) / TUBE.height
    const rm = (TUBE.radiusTop + TUBE.radiusBottom) / 2 - TUBE.wall / 2
    const flat = g.toNonIndexed()
    const pos = flat.getAttribute('position')
    // how far a point is sunk below its face (the outer one or the bore's), measured on the side's chord as the wall is drawn
    const sunk = (x: number, y: number, z: number): number => {
      const a = Math.atan2(x, z)
      const step = (Math.PI * 2) / n
      const chord = Math.cos(step / 2) / Math.cos((((a % step) + step) % step) - step / 2)
      const r = Math.hypot(x, z) / chord
      return r > outerAt(y) - TUBE.wall / 2 ? outerAt(y) - r : r - (outerAt(y) - TUBE.wall)
    }
    const key = (x: number, y: number, z: number): string => [x, y, z].map((c) => Math.round(c * 1e6)).join(',')
    const edges = new Map<string, { count: number; du: number; dv: number }>()
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const p = [0, 1, 2].map((k) => [pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)] as const)
      const d = p.map(([x, y, z]) => sunk(x, y, z))
      if (Math.max(...d) - Math.min(...d) > 1e-6 || d[0]! < 1e-5) continue
      for (let k = 0; k < 3; k++) {
        const P = p[k]!, Q = p[(k + 1) % 3]!
        const [kp, kq] = [key(...P), key(...Q)].sort()
        const at = `${kp}|${kq}|${d[0]!.toFixed(5)}`
        const e = edges.get(at)
        if (e) e.count++
        else edges.set(at, { count: 1, du: (Math.atan2(Q[0], Q[2]) - Math.atan2(P[0], P[2])) * rm, dv: Q[1] - P[1] })
      }
    }
    return [...edges.values()].filter((e) => e.count === 1).map(({ du, dv }) => ({ du, dv }))
  }

  /**
   * Concrete spalls along its fractures, round the stones: the outline of a flake is curved and ragged and keeps to no direction (Kennedy 1976; the scabs of
   * punched slabs). The share of its length that runs along the wall's rows or columns (within `TURN` of one) is the share a line of no preferred direction
   * has there, `4 · 2·TURN / 2π`, give or take; a flake drawn as the drawing's own cells (a staircase of pixels, a voxel look) runs along them nearly all its length.
   */
  /** The street's rounds (7.62 mm, five lanes 4 cm apart, three heights a centimetre apart) at the height `y`: each an entry crater in the outer face, its tunnel through the wall, and, a hand higher, the scab of its exit from the bore (as game-destruction-three `craterTubeMesh` gives them). */
  const rounds = (y: number) => {
    const r = 0.155
    return [-2, -1, 0, 1, 2].flatMap((lane) => [0, 1, 2].flatMap((row) => [
      { angle: (lane * 0.04) / r, y: y + row * 0.01, radius: 0.026, depth: TUBE.wall * 0.42, face: 1 as const, seed: 0.13 * (lane + 3) + 0.05 * row, caliber: 0.0076, penetration: TUBE.wall },
      { angle: (lane * 0.04) / r, y: y + 0.2 + row * 0.01, radius: 0.047, depth: TUBE.wall * 0.6, face: -1 as const, seed: 0.71 * (lane + 3) + 0.03 * row, exit: true, caliber: 0.0076 },
    ]))
  }

  it('is closed, every step of its flakes met by the flat, the riser or the end beside it, even where they reach the end of the tube; no two faces on one plane (§13)', () => {
    for (const y of [0, TUBE.height / 2 - 0.23]) {
      const craters = rounds(y)
      const g = tubeGeometry(THREE, TUBE, { craters })
      // the seams of the broken stretch with the plain wall under and over it (a side's band against its fine columns), not the ends of the tube: its fine rows
      // reach 1.6 radii past the craters (FINE_PAD)
      const seams = [Math.min(...craters.map((c) => c.y - 1.6 * c.radius)), Math.max(...craters.map((c) => c.y + 1.6 * c.radius))].filter((v) => Math.abs(v) < TUBE.height / 2 - 1e-6)
      const onSeam = (i: number, j: number): boolean => seams.some((v) => Math.abs(pos.getY(i) - v) < 1e-6 && Math.abs(pos.getY(j) - v) < 1e-6)
      const flat = g.toNonIndexed()
      const pos = flat.getAttribute('position')
      const key = (i: number): string => [pos.getX(i), pos.getY(i), pos.getZ(i)].map((c) => Math.round(c * 1e6)).join(',')
      const edges = new Map<string, number>()
      for (let i = 0; i + 2 < pos.count; i += 3) {
        const k = [key(i), key(i + 1), key(i + 2)]
        // (a triangle folded flat to a line, where both faces meet, has no inside to close)
        if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) continue
        for (let e = 0; e < 3; e++) {
          if (onSeam(i + e, i + ((e + 1) % 3))) continue
          const at = [k[e]!, k[(e + 1) % 3]!].sort().join('|')
          edges.set(at, (edges.get(at) ?? 0) + 1)
        }
      }
      const loose = [...edges.entries()].filter(([, count]) => count !== 2)
      expect(loose.length, `edges of the drawn wall with no face across them (${y.toFixed(2)} m up): ${loose.slice(0, 3).map(([e]) => e).join(' ; ')}`).toBe(0)
      expect(coincidentFacesOf(new THREE.Mesh(g, new THREE.MeshBasicMaterial()) as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
    }
  })

  /** The flats of a broken face: each a piece of the face sunk alike (by `depth`, below the outer face or over the bore's), with its area and its outline's length. */
  const flatsOf = (g: THREE.BufferGeometry, tube: typeof TUBE = TUBE): Array<{ depth: number; outer: boolean; area: number; edge: number }> => {
    const n = tube.segments
    const outerAt = (y: number): number => tube.radiusBottom + ((tube.radiusTop - tube.radiusBottom) * (y + tube.height / 2)) / tube.height
    const pos = g.toNonIndexed().getAttribute('position')
    const sunk = (x: number, y: number, z: number): [number, boolean] => {
      const a = Math.atan2(x, z)
      const step = (Math.PI * 2) / n
      const chord = Math.cos(step / 2) / Math.cos((((a % step) + step) % step) - step / 2)
      const r = Math.hypot(x, z) / chord
      return r > outerAt(y) - tube.wall / 2 ? [outerAt(y) - r, true] : [r - (outerAt(y) - tube.wall), false]
    }
    const key = (i: number): string => [pos.getX(i), pos.getY(i), pos.getZ(i)].map((c) => Math.round(c * 1e6)).join(',')
    // the triangles of the flats, joined where they share an edge at the same depth
    const parent = new Map<number, number>()
    const find = (t: number): number => {
      while (parent.get(t) !== t) t = parent.get(t)!
      return t
    }
    const tris: Array<{ depth: number; outer: boolean; area: number; edges: string[] }> = []
    const byEdge = new Map<string, number[]>()
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const d = [0, 1, 2].map((k) => sunk(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)))
      if (Math.max(...d.map((q) => q[0])) - Math.min(...d.map((q) => q[0])) > 1e-6 || d[0]![0] < 1e-5) continue
      const A = new THREE.Vector3().fromBufferAttribute(pos, i), B = new THREE.Vector3().fromBufferAttribute(pos, i + 1), C = new THREE.Vector3().fromBufferAttribute(pos, i + 2)
      const area = B.clone().sub(A).cross(C.clone().sub(A)).length() / 2
      if (area < 1e-12) continue
      const t = tris.length
      const edges = [0, 1, 2].map((k) => [key(i + k), key(i + ((k + 1) % 3))].sort().join('|') + `|${d[0]![0].toFixed(5)}`)
      tris.push({ depth: d[0]![0], outer: d[0]![1], area, edges })
      parent.set(t, t)
      for (const e of edges) byEdge.set(e, [...(byEdge.get(e) ?? []), t])
    }
    for (const list of byEdge.values()) for (const t of list.slice(1)) parent.set(find(t), find(list[0]!))
    const flats = new Map<number, { depth: number; outer: boolean; area: number; edge: number }>()
    for (const [t, tri] of tris.entries()) {
      const f = flats.get(find(t)) ?? { depth: tri.depth, outer: tri.outer, area: 0, edge: 0 }
      f.area += tri.area
      flats.set(find(t), f)
    }
    for (const [e, list] of byEdge) {
      if (list.length !== 1) continue
      const [p, q] = e.split('|').slice(0, 2).map((k) => k.split(',').map((c) => Number(c) / 1e6))
      flats.get(find(list[0]!))!.edge += Math.hypot(p![0]! - q![0]!, p![1]! - q![1]!, p![2]! - q![2]!)
    }
    return [...flats.values()]
  }

  it('breaks a wall of any thickness into its own flakes: a metre of wall, flakes as deep as its scab goes, no two faces on one plane (§13)', () => {
    // a piece of a flake is keyed by its triangle and its level: 64 fixed levels ran out past ~0.29 m of the thinnest flakes (4.75 mm); now as many as the cuts
    // (the scab a charge leaves in the face: a cone 2 m across and 80 cm deep, its side flat enough for flakes all the way down)
    const thick = { radiusTop: 1.2, radiusBottom: 1.2, height: 3.6, segments: 24, wall: 1 }
    const g = tubeGeometry(THREE, thick, { craters: [{ angle: 0, y: 0, radius: 1, depth: 0.8, face: 1, seed: 0.21, exit: true }] })
    const position = g.getAttribute('position').array as ArrayLike<number>
    expect(Array.from(position).every(Number.isFinite)).toBe(true)
    expect(Math.max(...flatsOf(g, thick).map((f) => f.depth)), 'the deepest flat').toBeGreaterThan(0.3)
    expect(coincidentFacesOf(new THREE.Mesh(g, new THREE.MeshBasicMaterial()) as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
  }, 120000)

  it('breaks off flakes of many thicknesses, as the stones they tear round: the steps between its flats are not all one height (a map of contour lines)', () => {
    const flats = flatsOf(tubeGeometry(THREE, TUBE, { craters: rounds(0) }))
    // the steps from each face down to each flat under it and from flat to flat (each depth once)
    const steps: number[] = []
    for (const outer of [true, false]) {
      const depths = [...new Set(flats.filter((f) => f.outer === outer).map((f) => Math.round(f.depth * 1e5)))].sort((a, b) => a - b).map((d) => d / 1e5)
      depths.forEach((d, i) => steps.push(d - (i === 0 ? 0 : depths[i - 1]!)))
    }
    expect(steps.length, 'no flats drawn').toBeGreaterThanOrEqual(4)
    const mean = steps.reduce((a, b) => a + b, 0) / steps.length
    const cv = Math.sqrt(steps.reduce((a, b) => a + (b - mean) ** 2, 0) / steps.length) / mean
    // a staircase of one height has none; a flake is from 4.75 to 16 mm thick (the grading of the coarse aggregate, NBR 7211, CRE NTCRE 009/01), which spreads its
    // thicknesses by 0.31 of their mean: the steps keep at least a third of that
    expect(cv, `spread of the steps' heights (${steps.map((d) => (d * 1000).toFixed(1)).join(', ')} mm)`).toBeGreaterThan(0.31 / 3)
  })

  it('has no flat smaller than a flake: the least is a stone\'s face across (16 mm aggregate) and a stone\'s radius wide, round the rounds and round a breach', () => {
    const r = 0.155
    const breach = [-1, 0, 1].flatMap((i) => [{ angle: (i * 0.05) / r, width: 0.05, y0: -0.025, y1: 0.025 }, { angle: (i * 0.05) / r, width: 0.05, y0: 0.025, y1: 0.075 }])
    for (const gaps of [{ craters: rounds(0) }, { holes: breach }]) {
      const flats = flatsOf(tubeGeometry(THREE, TUBE, gaps))
      expect(flats.length).toBeGreaterThan(0)
      const STONE = 0.008
      const small = flats.filter((f) => f.area < Math.PI * STONE ** 2 || (2 * f.area) / f.edge < STONE)
      expect(small.map((f) => `${(f.area * 1e6).toFixed(0)} mm² ${((2 * f.area * 1000) / f.edge).toFixed(1)} mm wide at ${(f.depth * 1000).toFixed(1)} mm`), 'flats smaller than a flake').toEqual([])
    }
  })

  it('has the outline of each flake curved by the fracture, not stepped along the rows and columns of the drawing', () => {
    // the rounds of the houses room's street, the exits a hand higher so the two do not meet through the wall
    const craters = rounds(0)
    const outline = flakeOutline(tubeGeometry(THREE, TUBE, { craters }))
    const TURN = (5 * Math.PI) / 180
    let along = 0, total = 0
    for (const { du, dv } of outline) {
      const len = Math.hypot(du, dv)
      total += len
      if (Math.abs(du) <= Math.tan(TURN) * Math.abs(dv) || Math.abs(dv) <= Math.tan(TURN) * Math.abs(du)) along += len
    }
    expect(total, 'no flakes drawn').toBeGreaterThan(0.5)
    const anyWay = (4 * 2 * TURN) / (2 * Math.PI)
    expect(along / total, `share of the flakes' outline along a row or a column of the drawing (${(along / total).toFixed(2)}; a line of no direction ${anyWay.toFixed(2)})`).toBeLessThan(2 * anyWay)
  })

  it('opens the wall along the line where the two faces\' cones meet, not along the rows and columns of the drawing', () => {
    // the street's rounds, each exit's scab right behind its entry, so the two meet through the wall
    const craters = rounds(0).map((c) => (c.face === -1 ? { ...c, y: c.y - 0.2, depth: TUBE.wall * 0.8 } : c))
    const g = tubeGeometry(THREE, TUBE, { craters }).toNonIndexed()
    const pos = g.getAttribute('position')
    const rm = (TUBE.radiusTop + TUBE.radiusBottom) / 2 - TUBE.wall / 2
    const key = (i: number): string => [pos.getX(i), pos.getY(i), pos.getZ(i)].map((c) => Math.round(c * 1e6)).join(',')
    // the edge of the opening is where a triangle of the outer face (its normal out of the wall) meets one of the bore's (its normal into it); the risers of
    // the flakes and the ends of the tube lean neither way
    const edges = new Map<string, { faces: number[]; du: number; dv: number }>()
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const [A, B, C] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
      const normal = B.clone().sub(A).cross(C.clone().sub(A))
      if (normal.length() < 1e-12) continue
      normal.normalize()
      const centre = A.clone().add(B).add(C).divideScalar(3)
      const radial = (normal.x * centre.x + normal.z * centre.z) / Math.hypot(centre.x, centre.z)
      const face = radial > 0.05 ? 1 : radial < -0.05 ? -1 : 0
      for (let k = 0; k < 3; k++) {
        const P = [A, B, C][k]!, Q = [A, B, C][(k + 1) % 3]!
        const at = [key(i + k), key(i + ((k + 1) % 3))].sort().join('|')
        const e = edges.get(at) ?? { faces: [], du: (Math.atan2(Q.x, Q.z) - Math.atan2(P.x, P.z)) * rm, dv: Q.y - P.y }
        e.faces.push(face)
        edges.set(at, e)
      }
    }
    const TURN = (5 * Math.PI) / 180
    let along = 0, total = 0
    for (const { faces, du, dv } of edges.values()) {
      if (!faces.includes(1) || !faces.includes(-1)) continue
      const len = Math.hypot(du, dv)
      total += len
      if (Math.abs(du) <= Math.tan(TURN) * Math.abs(dv) || Math.abs(dv) <= Math.tan(TURN) * Math.abs(du)) along += len
    }
    expect(total, 'no opening drawn').toBeGreaterThan(0.1)
    const anyWay = (4 * 2 * TURN) / (2 * Math.PI)
    expect(along / total, `share of the opening's edge along a row or a column of the drawing (${(along / total).toFixed(2)}; a line of no direction ${anyWay.toFixed(2)})`).toBeLessThan(2 * anyWay)
  })
})
