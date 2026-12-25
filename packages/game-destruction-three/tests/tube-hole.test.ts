import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDestruction } from '@adatechnology/game-destruction'
import { coincidentFacesOf, tubeGeometry, tubeOf } from '@adatechnology/game-shapes-three'
import type { DestructibleSpec, DestructionEvent } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '../src/renderer'
import { severMesh } from '../src/sever-mesh'
import { craterTubeMesh } from '../src/tube-hole'
import { MASK_CRATERS } from '../src/tube-mask'
import type { TubeMask } from '../src/tube-mask'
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
  /** The damage mask the renderer drew the rounds' craters on (`Visuals.markTube`): none until a round hit the pole. */
  const maskOf = (): TubeMask | undefined => (renderer as unknown as { bounds: Map<string, { parts: Map<string, { meshes: Array<{ tubeMask?: TubeMask }> }> }> }).bounds.get('pole')!.parts.get('stretch')!.meshes[0]!.tubeMask
  return { mesh, chips, rifle, shoot, firstFace, feed, world, renderer, maskOf }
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
    const holds = (x: number): boolean => solids.some((s) => Math.abs(at - s.center[1]!) < s.half[1]! && Math.abs(x - s.center[0]!) < s.half[0]! && Math.abs(chip.center[2] - s.center[2]!) < s.half[2]!)
    expect(holds(chip.center[0])).toBe(false)
    // and the strip of that side the gap leaves beside it, still drawn, still holds: a pole lying on it does not sink its teeth of wall into the ground
    const side = Math.max(...solids.map((s) => s.center[0]! + s.half[0]!)), other = Math.min(...solids.map((s) => s.center[0]! - s.half[0]!))
    const gap = chip.size[0]! / 2
    const strips = [[other, chip.center[0] - gap], [chip.center[0] + gap, side]].filter(([x0, x1]) => x1! - x0! > 0.02)
    expect(strips.length).toBeGreaterThan(0)
    for (const [x0, x1] of strips) expect(holds((x0! + x1!) / 2)).toBe(true)
  })

  it('leaves each round its own crater where it went in and a wider scab where it came out, in the faces they are on: on the damage mask, the tube not built (a gun round takes only its crater)', () => {
    const { mesh, rifle, maskOf } = build()
    const before = mesh.geometry
    // one round: it holes the wall and breaks no block out (a gun's round on reinforced concrete takes only its crater, its tunnel and its scab), so the tube is not built
    // for it: its craters are on the pole's damage mask (`TubeMask`), not in the tube's gaps
    rifle(1)
    expect(mesh.geometry, 'no build for a round that breaks no block').toBe(before)
    expect(tubeOf(mesh.geometry)!.gaps?.craters ?? []).toEqual([])
    const mask = maskOf()!
    const craters = mask.craters.filter((c) => !c.paint)
    // the near wall: entered from the street (its outer face), scabbed into the bore; the far wall: entered from the bore, scabbed out of its outer face
    const near = craters.filter((c) => Math.cos(c.angle) > 0)
    const far = craters.filter((c) => Math.cos(c.angle) < 0)
    const entry = near.filter((c) => c.face === 1)
    const scab = near.filter((c) => c.face === -1)
    expect(entry.length).toBeGreaterThanOrEqual(1)
    expect(scab.length).toBeGreaterThan(0)
    expect(Math.min(...scab.map((c) => c.radius))).toBeGreaterThan(Math.max(...entry.map((c) => c.radius)))
    expect(far.some((c) => c.face === -1)).toBe(true)
    // the street sees the craters: the outer face round the shot is sunk on the mask (what the shader draws), not flat; the round's tunnel is open through the wall
    const at = entry[0]!
    expect(mask.sunkAt(at.angle, at.y), 'the outer face round the shot is sunk').toBeGreaterThan(0)
    expect(mask.openAt(Math.sin(at.angle) * OUTER, at.y, Math.cos(at.angle) * OUTER), 'the round\'s tunnel is open').toBe(true)
    expect(coincidentFacesOf(mesh as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
  })

  it('builds the tube once for the craters and blocks of a round in a row, not once for each (a burst rebuilt a broken stretch some forty times a second); a round that breaks no block builds none', () => {
    const { mesh, shoot, maskOf } = build()
    let builds = 0
    let current = mesh.geometry
    Object.defineProperty(mesh, 'geometry', { configurable: true, get: () => current, set: (g: THREE.BufferGeometry) => { builds++; current = g } })
    shoot([0, Y, 6])
    // the round went through the near wall (its crater in the outer face, its scab in the bore's) and into the far wall: four craters on the mask, no block out, no build
    expect(maskOf()!.craters.length).toBeGreaterThanOrEqual(2)
    expect(builds, 'a crater is drawn on the mask: nothing built').toBe(0)
    // the rounds that wear a block through: each frame the world knocks blocks out of builds the tube once (the craters of the rounds that wore them through, the
    // blocks and the cut together), never once for each of them. Six builds when each crater and block built it, one per frame that breaks a block now
    for (const x of [0.01, -0.01, 0, 0.01, -0.01, 0]) {
      const frames = builds
      shoot([x, Y, 6])
      expect(builds - frames, 'builds in the frames of one round').toBeLessThanOrEqual(1)
    }
    expect(builds, 'the blocks the rounds wore out were drawn').toBeGreaterThan(0)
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
   * Forty rounds a metre up a pole, as a shooter keeps on its face (the street of the houses room: five lanes 4 cm apart, each round a centimetre or so off its aim). The
   * world knocks out the blocks their craters dug across (two rifle rounds in one block of a 5 cm wall); the drawing opens the wall inside them only where the rounds' cones broke it through (the entry's at 45°, the
   * exit's wider scab, the aggregate), so the blocks at the edge of the breach open only in part, and the edge does not run along their rows or their columns.
   */
  it('is drawn as the rounds broke it, not as the blocks went: its edge keeps to no row or column of them, and it stays inside them (§12)', () => {
    const { mesh, shoot, maskOf } = build()
    // a shooter's rounds spread round where they are aimed (a centimetre across, one and a half up): one fired down the tunnel of the round before it goes on through it.
    // Forty keep the pole's mask within its 64 craters (`MASK_CRATERS`): past it the craters fuse into round discs (`fuse`), and the edge the tube is given at a block gone is
    // theirs, smoother than the cones of the rounds themselves (the other checks of this test hold at sixty)
    for (let i = 0; i < 40; i++) shoot([0.04 * ((i % 5) - 2) + 0.01 * Math.sin(i * 12.9898), Y + 0.015 * Math.sin(i * 78.233), 6])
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
    // (a gun's round on reinforced concrete takes only that, `game-destruction`). That tunnel is on the pole's damage mask (the shader opens it, the world's shot passes it:
    // `TubeMask.openAt`); the tube's own drawing opens it only where a block the rounds wore through went (`roundsIn` hands it their craters), so it is never open where the
    // mask is not
    const mask = maskOf()!
    // (the tube's triangles follow the mask's analytic edge to within a sample step of this test: the faceted edge of a 7.62 mm hole is a few millimetres off the exact one)
    const maskOpen = (u: number, v: number): boolean => mask.openAt(Math.sin(u / rm) * rm, v, Math.cos(u / rm) * rm)
    const inTunnel = (u: number, v: number): boolean => [[0, 0], [STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP], [STEP, STEP], [-STEP, STEP], [STEP, -STEP], [-STEP, -STEP]].some(([du, dv]) => maskOpen(u + du!, v + dv!))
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
    // where each round went in through a block it knocked out, the wall is open: a look along its line passes the near wall, by the tube's drawing (the block gone) or by the
    // mask (a round after the block went leaves its crater on the mask only, the tube is not built again for it)
    const entries = mask.craters.filter((c) => !c.paint && c.face === 1 && Math.cos(c.angle) > 0 && inGone(c.angle * rm, c.y))
    expect(entries.length).toBeGreaterThan(0)
    expect(entries.filter((c) => !openAt(c.angle * rm, c.y) && !maskOpen(c.angle * rm, c.y)).map((c) => `${(c.angle * rm * 100).toFixed(1)} cm along, ${(c.y * 100).toFixed(1)} cm up`), 'shut where a round went through').toEqual([])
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
        // (the opening of the blocks gone, as drawn: the tube's own and the mask's; the tunnel of a round through a block that stands is not the breach's edge)
        for (let y = b0; y <= b1; y += STEP / 2) if ((openAt(...at(y)) || maskOpen(...at(y))) && inGone(...at(y))) opened.push(y)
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

describe('a pole shot past what its mask holds (MASK_CRATERS, CLAUDE.md §12)', () => {
  /**
   * The breach test above stays within 64 craters, so the edge is the rounds' own cones. Past them the mask fuses craters (`fuse`, `keepsWall`): this pins what the pole does then.
   * It never opens wall no round passed through (its open points all lie within a hole's reach of where a round went in or out, not in a fused disc spread over intact concrete),
   * and it keeps the holes it took.
   */
  it('keeps to 64 craters and opens no wall that no round passed through: every open point is by a hole a round made, each hole the mask took still open', () => {
    const { mesh, world, renderer, maskOf } = build()
    const passed: Array<readonly [number, number, number]> = []
    world.on('hole', (e) => {
      const ev = e as unknown as { worldPoint: [number, number, number]; exitPoint?: [number, number, number]; hole: { through: boolean } }
      if (!ev.hole.through) return
      passed.push(ev.worldPoint)
      if (ev.exitPoint) passed.push(ev.exitPoint)
    })
    for (let i = 0; i < 90; i++) {
      world.shoot([0.04 * ((i % 5) - 2) + 0.01 * Math.sin(i * 12.9898), Y + 0.03 * Math.sin(i * 78.233), 6], [0, 0, -1], 2000, 7.62, 'test')
      for (let k = 0; k < 4; k++) {
        world.update(1 / 60)
        renderer.update(1 / 60)
      }
    }
    const mask = maskOf()!
    expect(mask.craters.length).toBeLessThanOrEqual(MASK_CRATERS)
    expect(passed.length, 'rounds went through').toBeGreaterThan(40)
    // the mesh frame is the pole's: its middle at Y
    const local = passed.map(([x, y, z]) => [x, y - Y, z] as const)
    const reach = 0.04
    let open = 0
    const far: string[] = []
    for (let a = -0.5; a <= 0.5; a += 0.004 / OUTER) {
      for (let y = -0.1; y <= 0.1; y += 0.004) {
        for (const [x, z] of [[Math.sin(a) * OUTER, Math.cos(a) * OUTER], [Math.sin(a) * (OUTER - WALL), Math.cos(a) * (OUTER - WALL)]] as const) {
          if (!mask.openAt(x, y, z)) continue
          open++
          if (!local.some(([px, py, pz]) => Math.hypot(px - x, py - y, pz - z) < reach)) far.push(`${(x * 100).toFixed(1)}, ${(y * 100).toFixed(1)}, ${(z * 100).toFixed(1)}`)
        }
      }
    }
    expect(open, 'the pole is open where rounds went through').toBeGreaterThan(0)
    expect(far, 'open where no round passed').toEqual([])
    // each hole the mask took is open at its middle (a hole is never shut by the craters fused after it)
    const holes = mask.craters.filter((c) => !c.paint && c.face === 1 && !c.exit && mask.openAt(Math.sin(c.angle) * OUTER, c.y, Math.cos(c.angle) * OUTER))
    expect(holes.length).toBeGreaterThan(0)
    expect(coincidentFacesOf(mesh as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
  }, 120000)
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
  /**
   * The builds of the pole's tube in the frame of the round that wears a block through (a cut in the same frame, when `cut`): each time its geometry is replaced. Two rounds
   * before it leave only their craters, on the mask (a gun's round on reinforced concrete takes only its crater, so no block goes and no tube is built); the third wears the
   * block through, and it is that frame that builds the tube.
   */
  const buildsOf = (cut: boolean): { builds: number; mesh: THREE.Mesh; masked: number } => {
    const { mesh, world, renderer, feed, rifle, maskOf } = build()
    rifle(2)
    const seen: DestructionEvent[] = []
    world.on('*', (e) => seen.push(e))
    world.shoot([-0.01, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
    // the world's own events of the round are in the queue; the cut comes with them, in the same frame
    if (cut) feed({ ...seen[0]!, type: 'chip', object: 'pole', part: 'stretch', center: [0, 0.9, 0], size: [0.4, 0.1, 0.4], rotation: [0, 0, 0, 1], fragments: [], units: [], severed: { point: [0, 0.9, 0], normal: [0, 1, 0] } } as unknown as DestructionEvent)
    let builds = 0
    let current = mesh.geometry
    Object.defineProperty(mesh, 'geometry', { configurable: true, get: () => current, set: (g: THREE.BufferGeometry) => { builds++; current = g } })
    world.update(1 / 60)
    renderer.update(1 / 60)
    expect(seen.some((e) => e.type === 'chip'), 'the round wore a block through').toBe(true)
    return { builds, mesh, masked: maskOf()?.craters.length ?? 0 }
  }

  it('is cut without a build of its own: the tube is built once for the craters, the blocks and the cut together, not once before the cut and again after it', () => {
    const uncut = buildsOf(false)
    const cut = buildsOf(true)
    const tube = tubeOf(cut.mesh.geometry)!
    // (cut at 0.9 m world, 0.3 m over the tube's middle: the stub is 0.9 m of the 1.2)
    expect(tube.height).toBeCloseTo(0.9, 3)
    // what the rounds broke before the cut is on the stub: the block they wore through in its gaps (with the craters of the rounds that wore it, `roundsIn`), and every crater on its mask
    expect((tube.gaps?.craters?.length ?? 0) + (tube.gaps?.holes?.length ?? 0), 'what the round broke before the cut is on the stub').toBeGreaterThan(0)
    expect(cut.masked, 'the craters of the rounds are on the stub\'s mask').toBeGreaterThan(0)
    expect(uncut.builds, 'the frame that wears a block through builds the tube').toBeGreaterThan(0)
    expect(cut.builds).toBeLessThanOrEqual(uncut.builds)
  })
})
