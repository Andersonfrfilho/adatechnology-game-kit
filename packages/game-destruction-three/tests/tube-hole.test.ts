import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDestruction } from '@adatechnology/game-destruction'
import { coincidentFacesOf, tubeGeometry, tubeOf } from '@adatechnology/game-shapes-three'
import type { DestructibleSpec, DestructionEvent } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '../src/renderer'
import { severMesh } from '../src/sever-mesh'
import { craterTubeMesh } from '../src/tube-hole'
import { Visuals } from '../src/visual'
import { physicsOption } from './setup-physics'

/**
 * A spun concrete pole is a tube (game-urban-three draws it so, game-shapes-three `tubeGeometry`): a round that breaks a block out of its wall leaves a gap through the
 * wall, its bore showing through it, not a patch painted on a face that hides the bore behind it.
 */
const OUTER = 0.2
const WALL = 0.05
const HEIGHT = 1.2
const Y = 0.6

const tubeSpec = (): DestructibleSpec => ({
  name: 'pole',
  fixed: true,
  parts: [{
    id: 'stretch', material: 'concrete', anchored: true, structure: { role: 'column' },
    reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 }, units: { size: [WALL, WALL, WALL], bond: 'stack', mortar: 'concrete' },
    shape: { kind: 'cylinder', radius: OUTER, height: HEIGHT }, thickness: WALL, fill: 1 - ((OUTER - WALL) / OUTER) ** 2, position: [0, Y, 0], mass: 120,
  }],
})

/** The tube drawn as the street draws a spun pole (`tubeGeometry`, 24 sides), and its near wall held by one box (`userData.solids`). */
const tubeMesh = (marked: boolean): THREE.Mesh => {
  const geometry = tubeGeometry(THREE, { radiusTop: OUTER, radiusBottom: OUTER, height: HEIGHT, segments: 24, wall: WALL })
  if (!marked) delete geometry.userData.tube
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xa9a9a1 }))
  mesh.position.y = Y
  mesh.userData.solids = [{ center: [0, 0, OUTER - WALL / 2], half: [0.05, HEIGHT / 2, WALL / 2], rotation: [0, 0, 0, 1], kind: 'box' }]
  return mesh
}

const build = (marked = true) => {
  const world = createDestruction({ seed: 3 })
  world.add(tubeSpec(), { id: 'pole' })
  const scene = new THREE.Scene()
  const root = new THREE.Group()
  const mesh = tubeMesh(marked)
  root.add(mesh)
  scene.add(root)
  root.updateMatrixWorld(true)
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity })
  renderer.bind('pole', root, { parts: { stretch: mesh } })
  const chips: Array<Extract<DestructionEvent, { type: 'chip' }>> = []
  world.on('chip', (e) => chips.push(e as Extract<DestructionEvent, { type: 'chip' }>))
  /** One rifle round from the street at `from`, straight in, and the frames the world and the drawing take over it. */
  const shoot = (from: readonly [number, number, number]): void => {
    world.shoot([...from], [0, 0, -1], 2000, 7.62, 'test')
    for (let k = 0; k < 4; k++) {
      world.update(1 / 60)
      renderer.update(1 / 60)
    }
  }
  // a rifle's rounds on one place spread by a centimetre or so: one fired down the tunnel the round before it left goes on through it and breaks nothing more
  const rifle = (rounds: number): void => {
    for (let i = 0; i < rounds; i++) shoot([[0, 0.01, -0.01][i % 3]!, Y, 6])
  }
  /** Where a look from the street at `[x, y]` first meets the drawn tube (z), or null. */
  const firstFace = (x = 0, y = Y): number | null => {
    mesh.updateMatrixWorld(true)
    const hit = new THREE.Raycaster(new THREE.Vector3(x, y, 6), new THREE.Vector3(0, 0, -1)).intersectObject(mesh, false)[0]
    return hit ? hit.point.z : null
  }
  /** The renderer and the world, to hand the renderer an event the world did not say in this frame. */
  const feed = (ev: DestructionEvent): void => void (renderer as unknown as { queue: DestructionEvent[] }).queue.push(ev)
  return { mesh, chips, rifle, shoot, firstFace, feed, world, renderer }
}

describe('a block knocked out of the wall of a tube the renderer draws', () => {
  it('opens a gap through the wall: a look through it meets the bore and the far wall', () => {
    const { chips, rifle, firstFace } = build()
    expect(firstFace()).toBeCloseTo(OUTER, 2)
    rifle(4)
    expect(chips.some((c) => !c.torn)).toBe(true)
    // along the rounds' line, through the block that went (it opens where their cones broke it through, not as its square): past the near wall and its bore, the
    // inside face of the far wall, or nothing when the round holed that one too
    const seen = firstFace(0, Y)
    expect(seen === null || seen < -(OUTER - WALL) + 0.01).toBe(true)
  })

  it('draws the broken wall round the gap, between the outer face and the bore, so the gap has an edge and not a square cut', () => {
    const { mesh, chips, rifle } = build()
    rifle(4)
    const chip = chips.find((c) => !c.torn)!
    const position = mesh.geometry.getAttribute('position')
    const local = chip.center[1] - Y
    let inWall = 0
    for (let i = 0; i < position.count; i++) {
      const r = Math.hypot(position.getX(i), position.getZ(i))
      // a point of the drawing inside the wall's thickness, near the block that went: the faces sunk towards the gap and meeting at its edge
      if (Math.abs(position.getY(i) - local) < 0.06 && position.getZ(i) > 0 && r > OUTER - WALL + 0.005 && r < OUTER - 0.005) inWall++
    }
    expect(inWall).toBeGreaterThan(20)
  })

  it('takes the gap out of the box the wall collides as: nothing undrawn holds anything (§12)', () => {
    const { mesh, chips, rifle } = build()
    rifle(4)
    const chip = chips.find((c) => !c.torn)!
    const solids = mesh.userData.solids as Array<{ center: number[]; half: number[] }>
    const at = chip.center[1] - Y
    expect(solids.length).toBeGreaterThan(0)
    expect(solids.some((s) => Math.abs(at - s.center[1]!) < s.half[1]! && Math.abs(chip.center[2] - s.center[2]!) < s.half[2]!)).toBe(false)
  })

  it('leaves each round its own crater where it went in and a wider scab where it came out, in the faces they are on', () => {
    const { mesh, rifle } = build()
    // one round: it holes the wall and breaks no block out (a gun's round on reinforced concrete takes only its crater, its tunnel and its scab)
    rifle(1)
    const craters = tubeOf(mesh.geometry)!.gaps!.craters ?? []
    // the near wall: entered from the street (its outer face), scabbed into the bore; the far wall: entered from the bore, scabbed out of its outer face
    const near = craters.filter((c) => Math.cos(c.angle) > 0)
    const far = craters.filter((c) => Math.cos(c.angle) < 0)
    const entry = near.filter((c) => c.face === 1)
    const scab = near.filter((c) => c.face === -1)
    expect(entry.length).toBeGreaterThanOrEqual(1)
    expect(scab.length).toBeGreaterThan(0)
    expect(Math.min(...scab.map((c) => c.radius))).toBeGreaterThan(Math.max(...entry.map((c) => c.radius)))
    expect(far.some((c) => c.face === -1)).toBe(true)
    // the street sees the craters: the outer face round the shot is sunk, not flat
    const position = mesh.geometry.getAttribute('position')
    let sunk = 0
    for (let i = 0; i < position.count; i++) {
      const r = Math.hypot(position.getX(i), position.getZ(i))
      if (position.getZ(i) > 0.1 && Math.abs(position.getX(i)) < 0.05 && r < OUTER * Math.cos(Math.PI / 24) - 0.005 && r > OUTER - WALL + 0.005) sunk++
    }
    expect(sunk).toBeGreaterThan(20)
    expect(coincidentFacesOf(mesh as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
  })

  it('builds the tube once for the craters and blocks of a round in a row, not once for each (a burst rebuilt a broken stretch some forty times a second)', () => {
    const { mesh, shoot } = build()
    let builds = 0
    let current = mesh.geometry
    Object.defineProperty(mesh, 'geometry', { configurable: true, get: () => current, set: (g: THREE.BufferGeometry) => { builds++; current = g } })
    shoot([0, Y, 6])
    const craters = tubeOf(mesh.geometry)!.gaps!.craters ?? []
    // the round went through the near wall (its crater in the outer face, its scab in the bore's) and into the far wall. Six builds when each crater and block built
    // it; now the craters of a hole wait together and are built before what reads the drawn wall: the next hole finding its exit on it, and the spalls laid on it
    expect(craters.length).toBeGreaterThanOrEqual(2)
    expect(builds).toBeLessThanOrEqual(4)
  })

  it('a part not drawn as a tube keeps its face whole and takes the patch on it', () => {
    const { rifle, chips, firstFace } = build(false)
    rifle(4)
    const chip = chips.find((c) => !c.torn)!
    expect(firstFace(chip.center[0], chip.center[1])).toBeCloseTo(OUTER, 1)
  })
})

describe('a breach that rifle rounds knock through the wall of a tube', () => {
  /**
   * Sixty rounds a metre up a pole, as a shooter keeps on its face (the street of the houses room: five lanes 4 cm apart, each round a centimetre or so off its aim). The
   * world knocks out the blocks their craters dug across (two rifle rounds in one block of a 5 cm wall); the drawing opens the wall inside them only where the rounds' cones broke it through (the entry's at 45°, the
   * exit's wider scab, the aggregate), so the blocks at the edge of the breach open only in part, and the edge does not run along their rows or their columns.
   */
  it('is drawn as the rounds broke it, not as the blocks went: its edge keeps to no row or column of them, and it stays inside them (§12)', () => {
    const { mesh, shoot } = build()
    // a shooter's rounds spread round where they are aimed (a centimetre across, one and a half up): one fired down the tunnel of the round before it goes on through it
    for (let i = 0; i < 60; i++) shoot([0.04 * ((i % 5) - 2) + 0.01 * Math.sin(i * 12.9898), Y + 0.015 * Math.sin(i * 78.233), 6])
    const tube = tubeOf(mesh.geometry)!
    // the near wall's blocks gone (the street side, round +z), in the tube's own frame: u along the round (m, at the middle of the wall), v up it
    const rm = OUTER - WALL / 2
    const gone = (tube.gaps?.holes ?? []).filter((h) => Math.cos(h.angle) > 0).map((h) => ({ u0: h.angle * rm - h.width / 2, u1: h.angle * rm + h.width / 2, v0: h.y0, v1: h.y1 }))
    expect(gone.length, 'the rounds knocked no block out of the near wall').toBeGreaterThan(3)
    const inGone = (u: number, v: number): boolean => gone.some((b) => u >= b.u0 && u <= b.u1 && v >= b.v0 && v <= b.v1)
    // whether the drawn wall is open at (u, v): a look from the axis out passes it, so no triangle of the drawing, seen from the axis by its bearing and height,
    // covers (u, v) (the triangles kept in cells of `CELL`, so a look tests only the few round it, not the whole broken tube as a ray cast does)
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.getIndex()
    const CELL = 0.005
    const cells = new Map<string, Array<readonly number[]>>()
    const corners = index ? index.count : position.count
    for (let t = 0; t + 2 < corners; t += 3) {
      const p = [0, 1, 2].map((k) => (index ? index.getX(t + k) : t + k)).map((i) => [Math.atan2(position.getX(i), position.getZ(i)) * rm, position.getY(i)] as const)
      const us = p.map((q) => q[0]), vs = p.map((q) => q[1])
      // (a triangle across the back of the tube, where the bearing turns round, is never where the near wall is looked at; one seen edge on covers nothing)
      if (Math.max(...us) - Math.min(...us) > Math.PI * rm) continue
      const area = (p[1]![0] - p[0]![0]) * (p[2]![1] - p[0]![1]) - (p[2]![0] - p[0]![0]) * (p[1]![1] - p[0]![1])
      if (Math.abs(area) < 1e-14) continue
      const tri = [p[0]![0], p[0]![1], p[1]![0], p[1]![1], p[2]![0], p[2]![1], area]
      for (let i = Math.floor(Math.min(...us) / CELL); i <= Math.floor(Math.max(...us) / CELL); i++) {
        for (let j = Math.floor(Math.min(...vs) / CELL); j <= Math.floor(Math.max(...vs) / CELL); j++) {
          const list = cells.get(`${i},${j}`)
          if (list) list.push(tri)
          else cells.set(`${i},${j}`, [tri])
        }
      }
    }
    const covers = (tri: readonly number[], u: number, v: number): boolean => {
      const [ax, ay, bx, by, cx, cy, area] = tri as [number, number, number, number, number, number, number]
      const s = ((bx - u) * (cy - v) - (cx - u) * (by - v)) / area
      const t = ((cx - u) * (ay - v) - (ax - u) * (cy - v)) / area
      return s >= -1e-9 && t >= -1e-9 && 1 - s - t >= -1e-9
    }
    const openAt = (u: number, v: number): boolean => !(cells.get(`${Math.floor(u / CELL)},${Math.floor(v / CELL)}`) ?? []).some((tri) => covers(tri, u, v))
    const STEP = 0.003
    const u0 = Math.min(...gone.map((b) => b.u0)), u1 = Math.max(...gone.map((b) => b.u1))
    const v0 = Math.min(...gone.map((b) => b.v0)), v1 = Math.max(...gone.map((b) => b.v1))
    // a round through the wall whose block still stands leaves its tunnel open: its calibre round the line from its crater in the outer face to its scab in the bore's
    // (a gun's round on reinforced concrete takes only that, `game-destruction`); each crater a round went in by is followed by the scab it came out by
    const near = (tube.gaps?.craters ?? []).filter((c) => Math.cos(c.angle) > 0)
    const tunnels = near.flatMap((c, k) => {
      const out = near[k + 1]
      return !c.exit && c.face === 1 && out?.exit ? [{ a: [c.angle * rm, c.y], b: [out.angle * rm, out.y], reach: c.caliber ?? 0 }] : []
    })
    const inTunnel = (u: number, v: number): boolean => tunnels.some(({ a, b, reach }) => {
      const [ax, ay] = a as [number, number], [bx, by] = b as [number, number]
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((u - ax) * (bx - ax) + (v - ay) * (by - ay)) / l2)) : 0
      return Math.hypot(u - ax - t * (bx - ax), v - ay - t * (by - ay)) <= reach
    })
    // the drawn opening, sampled over the blocks gone and round them: open only where a block went or a round's tunnel goes through (§12, a millimetre for the ray)
    const past: string[] = []
    let open = 0
    for (let u = u0 - 0.01; u <= u1 + 0.01; u += STEP) {
      for (let v = v0 - 0.01; v <= v1 + 0.01; v += STEP) {
        const o = openAt(u, v)
        if (!o) continue
        open++
        if (![[0, 0], [0.001, 0], [-0.001, 0], [0, 0.001], [0, -0.001]].some(([du, dv]) => inGone(u + du!, v + dv!)) && !inTunnel(u, v)) past.push(`${(u * 100).toFixed(1)} cm along, ${(v * 100).toFixed(1)} cm up`)
      }
    }
    expect(past, 'open where the concrete still stands').toEqual([])
    expect(open, 'the breach is not drawn open').toBeGreaterThan(0)
    // where each round went in through a block it knocked out, the wall is open: a look along its line passes the near wall
    const entries = (tube.gaps?.craters ?? []).filter((c) => c.face === 1 && Math.cos(c.angle) > 0 && inGone(c.angle * rm, c.y))
    expect(entries.length).toBeGreaterThan(0)
    expect(entries.filter((c) => !openAt(c.angle * rm, c.y)).map((c) => `${(c.angle * rm * 100).toFixed(1)} cm along, ${(c.y * 100).toFixed(1)} cm up`), 'shut where a round went through').toEqual([])
    // its broken faces, stepped and faceted, have no two faces on one plane (CLAUDE.md §13)
    expect(coincidentFacesOf(mesh as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
    // how far in from the edge of the blocks gone the opening ends, along each column (its top and bottom) and each row (its two sides): the inset of a straight edge
    // that keeps to a row or a column of the blocks is one number along it, the edge the cones broke wanders off it
    const insets: number[][] = []
    const edge = (along: 'columns' | 'rows'): void => {
      const [a0, a1, b0, b1] = along === 'columns' ? [u0, u1, v0, v1] : [v0, v1, u0, u1]
      const lo: number[] = [], hi: number[] = []
      for (let x = a0; x <= a1; x += STEP) {
        const at = (y: number): [number, number] => (along === 'columns' ? [x, y] : [y, x])
        const opened: number[] = []
        // (the opening of the blocks gone: the tunnel of a round through a block that stands is not the breach's edge)
        for (let y = b0; y <= b1; y += STEP / 2) if (openAt(...at(y)) && inGone(...at(y))) opened.push(y)
        if (opened.length === 0) continue
        const top = Math.max(...opened), bottom = Math.min(...opened)
        // the edge of the blocks gone past the opening, along the same line
        let gt = top, gb = bottom
        while (inGone(...at(gt + STEP / 2))) gt += STEP / 2
        while (inGone(...at(gb - STEP / 2))) gb -= STEP / 2
        hi.push(gt - top)
        lo.push(bottom - gb)
      }
      insets.push(hi, lo)
    }
    edge('columns')
    edge('rows')
    // the longest stretch of each edge that keeps within a stone of the aggregate (16 mm) of one line along the row or the column: an edge that keeps to the blocks
    // runs so over a whole block and on into the next (the square of the blocks, inset: the whole breach), an edge the cones broke turns off it before (the blocks
    // the world cut the wall in, as wide and high as they are; a line of rounds may leave a level stretch of its own, shorter than that)
    const STONE = 0.016
    const block = [...gone.map((b) => Math.min(b.u1 - b.u0, b.v1 - b.v0))].sort((p, q) => p - q)[Math.floor(gone.length / 2)]!
    const runs = insets.map((xs) => {
      let best = 0
      for (let i = 0; i < xs.length; i++) {
        let lo = xs[i]!, hi = xs[i]!, j = i
        while (j + 1 < xs.length && Math.max(hi, xs[j + 1]!) - Math.min(lo, xs[j + 1]!) <= STONE) {
          j++
          lo = Math.min(lo, xs[j]!)
          hi = Math.max(hi, xs[j]!)
        }
        best = Math.max(best, (j - i) * STEP)
      }
      return best
    })
    expect(Math.max(...runs), `an edge of the opening keeps to a row or a column of the blocks gone over two blocks (${runs.map((x) => (x * 100).toFixed(1)).join(', ')} cm; a block ${(block * 100).toFixed(1)} cm)`).toBeLessThan(2 * block)
  }, 180000)
})

describe('a tube cut through', () => {
  it('stays a tube on each side, where it stood, and a round on it later leaves its round crater, not a block cut out', () => {
    const visuals = new Visuals(THREE, false, 1000)
    const below = tubeMesh(true)
    const above = below.clone(false)
    above.geometry = below.geometry.clone()
    const root = new THREE.Group()
    root.add(below, above)
    root.updateMatrixWorld(true)
    // a crater before the cut, on the side that stays below
    const low = visuals.makeMeshVis(below, 'pole')
    const high = visuals.makeMeshVis(above, 'pole')
    expect(craterTubeMesh(THREE, low, [0, 0.2, OUTER], 0.0076, false)).toBe(true)
    // cut at 0.5 m: below keeps [0, 0.5], above [0.5, 1.2]
    expect(severMesh(THREE, low, [0, 0.5, 0], [0, 1, 0])).toBe(true)
    expect(severMesh(THREE, high, [0, 0.5, 0], [0, -1, 0])).toBe(true)
    for (const [mesh, from, to] of [[below, 0, 0.5], [above, 0.5, 1.2]] as const) {
      expect(tubeOf(mesh.geometry), 'still a tube').not.toBeNull()
      mesh.updateWorldMatrix(true, false)
      const box = new THREE.Box3().setFromObject(mesh)
      expect(box.min.y).toBeCloseTo(from, 4)
      expect(box.max.y).toBeCloseTo(to, 4)
    }
    // the crater made before the cut is still on the side it was on
    expect(tubeOf(below.geometry)!.gaps?.craters).toHaveLength(1)
    expect(tubeOf(above.geometry)!.gaps?.craters ?? []).toHaveLength(0)
    // and a round on the piece above leaves a crater of the tube where it hit (world 0.9 m)
    above.updateMatrixWorld(true)
    expect(craterTubeMesh(THREE, high, [0, 0.9, OUTER], 0.0076, false)).toBe(true)
    const crater = tubeOf(above.geometry)!.gaps!.craters![0]!
    const tube = tubeOf(above.geometry)!
    expect(crater.y + (tube.offset ?? 0) + Y).toBeCloseTo(0.9, 4)
    expect(new THREE.Box3().setFromObject(above).min.y).toBeCloseTo(0.5, 3)
  })
})

describe('a round in a tube\'s wall', () => {
  it('leaves the round\'s own tunnel and depth in its crater (the world\'s hole): its caliber, how deep it went, and the scab of its exit', () => {
    const visuals = new Visuals(THREE, false, 1000)
    const mesh = tubeMesh(true)
    new THREE.Group().add(mesh).updateMatrixWorld(true)
    const mv = visuals.makeMeshVis(mesh, 'pole')
    const wall = tubeOf(mesh.geometry)!.wall
    // a 7.62 mm round through the wall: its hole 1.5 calibres wide, its path the wall
    expect(craterTubeMesh(THREE, mv, [0, 0.4, OUTER], 0.0114, false, { caliber: 0.0076, penetration: wall })).toBe(true)
    expect(craterTubeMesh(THREE, mv, [0, 0.4, OUTER - wall], 0.0114, true, { caliber: 0.0076, penetration: wall })).toBe(true)
    // a pistol round stopped 6 mm in: a crater that deep only (modified NDRC: under two calibres in, the crater is the whole of it)
    expect(craterTubeMesh(THREE, mv, [0, 0.8, OUTER], 0.009, false, { caliber: 0.009, penetration: 0.006 })).toBe(true)
    const [entry, exit, stopped] = tubeOf(mesh.geometry)!.gaps!.craters!
    expect(entry).toMatchObject({ face: 1, exit: false, caliber: 0.0076, penetration: wall })
    expect(exit).toMatchObject({ face: -1, exit: true, caliber: 0.0076 })
    expect(exit!.penetration).toBeUndefined()
    expect(stopped!.depth).toBeCloseTo(0.006, 6)
  })
})

describe('a pole cut through in the batch of the rounds that hit it', () => {
  /** The builds of the pole's tube in the frame of one round (a cut in the same frame, when `cut`): each time its geometry is replaced. */
  const buildsOf = (cut: boolean): { builds: number; mesh: THREE.Mesh } => {
    const { mesh, world, renderer, feed } = build()
    const seen: DestructionEvent[] = []
    world.on('*', (e) => seen.push(e))
    world.shoot([0, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
    // the world's own events of the round are in the queue; the cut comes with them, in the same frame
    if (cut) feed({ ...seen[0]!, type: 'chip', object: 'pole', part: 'stretch', center: [0, 0.9, 0], size: [0.4, 0.1, 0.4], rotation: [0, 0, 0, 1], fragments: [], units: [], severed: { point: [0, 0.9, 0], normal: [0, 1, 0] } } as unknown as DestructionEvent)
    let builds = 0
    let current = mesh.geometry
    Object.defineProperty(mesh, 'geometry', { configurable: true, get: () => current, set: (g: THREE.BufferGeometry) => { builds++; current = g } })
    world.update(1 / 60)
    renderer.update(1 / 60)
    return { builds, mesh }
  }

  it('is cut without a build of its own: the tube is built once for the craters, the blocks and the cut together, not once before the cut and again after it', () => {
    const uncut = buildsOf(false)
    const cut = buildsOf(true)
    const tube = tubeOf(cut.mesh.geometry)!
    // (cut at 0.9 m world, 0.3 m over the tube's middle: the stub is 0.9 m of the 1.2)
    expect(tube.height).toBeCloseTo(0.9, 3)
    expect((tube.gaps?.craters?.length ?? 0) + (tube.gaps?.holes?.length ?? 0), 'what the round broke before the cut is on the stub').toBeGreaterThan(0)
    expect(cut.builds).toBeLessThanOrEqual(uncut.builds)
  })
})
