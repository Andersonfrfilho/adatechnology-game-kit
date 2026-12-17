import type * as THREE_NS from 'three'

import type { Three } from './geometry'

/** A tapered tube round y: its outer radius at the top and the bottom, its height, the sides it is drawn with, and its wall. Centred on its middle (`offset` off the geometry's origin). */
export interface TubeShape {
  readonly radiusTop: number
  readonly radiusBottom: number
  readonly height: number
  readonly segments: number
  readonly wall: number
  /**
   * Where the middle of the tube lies along its axis in the geometry's frame (m, 0 by default): a tube cut through keeps the frame of its mesh, so what is left of it
   * stands where it stood. The gaps (`TubeHole.y0`, `TubeCrater.y`) are measured from the tube's own middle.
   */
  readonly offset?: number
}

/**
 * A block of the wall gone through it (a block the world knocked out): the angle of its middle round the tube (radians from +z towards +x), its width along the round
 * and the heights of its bottom and top (metres, the tube's frame). The drawing opens the wall there with a broken, rounded edge, not the block's square.
 */
export interface TubeHole {
  readonly angle: number
  readonly width: number
  readonly y0: number
  readonly y1: number
}

/**
 * A crater in one face of the wall: where a round went in (a cone of crushed cover) or came out (a wider scab). `face` 1 is the outer face, -1 the face of the bore;
 * `radius` and `depth` in metres, `seed` its own ragged edge and rough floor. Two that overlap are one crater; an entry and an exit that meet through the wall open it.
 */
export interface TubeCrater {
  readonly angle: number
  readonly y: number
  readonly radius: number
  readonly depth: number
  readonly face: 1 | -1
  readonly seed: number
}

/** What broke a tube's wall: the blocks gone through it and the craters in its faces. */
export interface TubeGaps {
  readonly holes?: readonly TubeHole[]
  readonly craters?: readonly TubeCrater[]
}

/** What a tube's geometry carries in `userData.tube`: what it was built from, so what breaks it can build it again with its gaps (`tubeGeometry`). */
export interface TubeData extends TubeShape {
  readonly gaps?: TubeGaps
}

/** The tube a geometry was built from (`userData.tube`), or null when it was not built as a tube. */
export const tubeOf = (geometry: THREE_NS.BufferGeometry): TubeData | null => {
  const tube = geometry.userData.tube as Partial<TubeData> | undefined
  if (!tube || typeof tube !== 'object') return null
  const numbers = [tube.radiusTop, tube.radiusBottom, tube.height, tube.segments, tube.wall]
  return numbers.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (tube as TubeData) : null
}

/** Each side of a broken tube is drawn in this many columns, and its broken stretch in rows this high (m): a crater is round to a centimetre, not a side's block. */
const SUB_COLUMNS = 10
const FINE_ROW = 0.008
/** How far past a crater's radius the fine rows reach (a share of it): the seam to the plain wall lies where nothing is broken (a hole's reach is its scab's). */
const FINE_PAD = 1.6
/**
 * A hole's edge: the blocks gone are blurred by a box `HOLE_KERNEL` of their size, and the wall is open where that share passes `HOLE_EDGE` (give or take
 * `HOLE_EDGE_NOISE` of the grain): round at the corners, ragged, merged with the blocks gone beside it, and never wider than the blocks the world took out.
 */
const HOLE_KERNEL = 0.8
const HOLE_EDGE = 0.6
const HOLE_EDGE_NOISE = 0.15
/** Metres the scab round a breach wanders by, times the noise (about ±0.4): a centimetre and a half, a coarse aggregate. */
const HOLE_WARP = 0.035
/** Times `GRAIN` the edge wanders over: about 4 cm from bulge to notch. */
const HOLE_WARP_SCALE = 2.2
/**
 * The edge of a breach through the wall is where the two faces' cones meet (Kennedy 1976, NDRC): the entry face gives in a cone of about 45° (it sinks the whole
 * wall over a lip a wall wide), the exit face in a scab `SCAB_WIDER` times as flat; the wall is open, inside the blocks gone, past the point where the two sunk
 * faces add up to the wall, `lipIn·lipOut / (lipIn + lipOut)` from the wall still standing. Each lip breaks along the aggregate (a coarse noise of its own over
 * `HOLE_TEAR_SCALE` times `GRAIN`, about 6 cm from lobe to notch) and is as long as the cube of the share of the wall gone round the point (the scab's blur): the
 * edge of one block stays the narrow bottom of its round's cones, the side of a breach of many rounds wanders by centimetres into it, never along its rows. It
 * only ever closes: the wall is open only in the blocks the world took out, never past them where the concrete still stops a round (CLAUDE.md §12). That is the
 * edge of a breach no round went through (a charge, a cut); in a block a round went through the edge is its rounds' own cones' (`brokenStretch`).
 */
const SCAB_WIDER = 1.8
const HOLE_TEAR_SCALE = 2.6
/** The cones break round the coarse aggregate (16 mm, CRE NTCRE 009/01): where they meet through the wall the edge passes either side of a stone, by its radius. */
const STONE = 0.008
/**
 * Round a breach both faces spall off (the cone of the entry, the wider scab of the exit: Kennedy 1976, NDRC): the blocks gone blurred by `SPALL_KERNEL` of their
 * size, the face sunk in full where `SPALL_FULL` of that blur is gone, down to `SPALL_STEPS` of `SPALL_LEVELS` levels of the half wall (the faces never meet there).
 * Round the blocks rounds went through the faces spall as their craters did, not as a blur of the blocks.
 */
const SPALL_KERNEL = 2.4
const SPALL_FULL = 0.35
const SPALL_STEPS = 3
/**
 * Concrete spalls in conchoidal flakes, each torn off round the stones in it: a flake is as thick as the mortar between two stones at least (`FLAKE_THIN`: 4.75 mm,
 * the finest grain of coarse aggregate, NBR 7211; thinner, the mortar crumbles and nothing comes off) and a whole stone at most (`AGGREGATE`: 16 mm, CRE NTCRE
 * 009/01), each its own, and its flat at least a stone's radius wide (`FLAKE_WIDE`, as `STONE`): each step's edge passes either side of a stone by its radius,
 * so two closer than that cross and are one; a flat smaller than a stone's face is the stone itself, and goes with the flat round it (so none is left where
 * the face is barely sunk). A flake comes off once the face is sunk `FLAKE_LEAST` into it, give or take as much with the aggregate. Where the face falls more
 * than a flake in a stone's radius (the steep cones by the hole), and over the floor the round crushed, no flat fits: the face is rough as it is sunk.
 */
const SPALL_LEVELS = 4
const FLAKE_THIN = 0.00475
const AGGREGATE = 0.016
const FLAKE_WIDE = 0.008
const FLAKE_LEAST = 0.3
/** Lattice of the aggregate's noise (m): a broken face is as rough as the stones in it (16 mm aggregate, CRE NTCRE 009/01). */
const GRAIN = 0.018

/** A number in [0, 1) fixed by `k`. */
const hash1 = (k: number): number => {
  const x = Math.sin(k * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

/** Smooth noise in [-1, 1] over the wall (arc length `s`, height `y`, metres), fixed by `seed`: the grain of broken concrete. */
const grain = (s: number, y: number, seed: number): number => {
  const gx = s / GRAIN, gy = y / GRAIN
  const ix = Math.floor(gx), iy = Math.floor(gy)
  const fx = gx - ix, fy = gy - iy
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy)
  const at = (a: number, b: number): number => hash1(a * 157.31 + b * 311.7 + seed * 1013.9) * 2 - 1
  const lo = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * ux
  const hi = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * ux
  return lo + (hi - lo) * uy
}

/** How much of a box kernel `k` wide, centred `d` off the middle of a span `w` wide, overlaps the span: a share of `k`. */
const overlap = (d: number, w: number, k: number): number => Math.max(0, Math.min((w + k) / 2 - Math.abs(d), w, k)) / k

/** Whether the wall `d` metres round the point (`a` its angle, `y` its height, `r` the radius of the middle of the wall), along it and up it, is all in the holes. */
const inBlocks = (holes: readonly TubeHole[], a: number, y: number, r: number, d: number): boolean =>
  [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]].every(([ds, dy]) =>
    holes.some((hole) => Math.abs(turnBetween(a + ds! / r, hole.angle)) * r <= hole.width / 2 + 1e-9 && y + dy! >= hole.y0 - 1e-9 && y + dy! <= hole.y1 + 1e-9))

/** The shortest turn from `b` to `a` (radians, in [-π, π]). */
const turnBetween = (a: number, b: number): number => {
  const d = (a - b) % (Math.PI * 2)
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d
}

/** The radius of a crater's edge at the bearing `phi` from its middle: ragged, by its seed. */
const craterEdge = (c: TubeCrater, phi: number): number =>
  c.radius * (1 + 0.16 * Math.sin(3 * phi + c.seed * 6.28) + 0.1 * Math.sin(5 * phi + c.seed * 17.1) + 0.07 * Math.sin(8 * phi + c.seed * 31.4))

/**
 * The geometry of a tube: its outer face, the face of its bore, and its two ends rings of its wall with the bore open. Each face has its own normals, so the edges
 * stay sharp. With `gaps`, the stretch they reach is drawn in fine rows and columns: each face sinks where a crater or the broken edge of a hole takes it, and where
 * the two faces meet through the wall the wall is open, the bore showing; the faces meet on the edge, so the broken wall closes itself. `userData.tube` keeps what it
 * was built from.
 */
export function tubeGeometry(THREE: Three, tube: TubeShape, gaps?: TubeGaps): THREE_NS.BufferGeometry {
  const { radiusTop: rt, radiusBottom: rb, height: h, wall } = tube
  const n = Math.max(3, Math.floor(tube.segments))
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number => {
    positions.push(x, y, z)
    normals.push(nx, ny, nz)
    uvs.push(u, v)
    return positions.length / 3 - 1
  }
  const outerAt = (y: number): number => rb + ((rt - rb) * (y + h / 2)) / h
  const innerAt = (y: number): number => Math.max(0, outerAt(y) - wall)
  const angle = (k: number): number => (k / n) * Math.PI * 2
  const holes = gaps?.holes ?? []
  const craters = gaps?.craters ?? []
  // a band of the tube between two heights, all round, outward (`out` 1, the outer face) or into the bore (-1): its normal leans by the taper
  const side = (out: 1 | -1, y0: number, y1: number): void => {
    const radius = out === 1 ? outerAt : innerAt
    const slope = (radius(-h / 2) - radius(h / 2)) / h
    const len = Math.hypot(1, slope)
    const first = positions.length / 3
    for (let k = 0; k <= n; k++) {
      const s = Math.sin(angle(k)), c = Math.cos(angle(k))
      const nx = (out * s) / len, ny = (out * slope) / len, nz = (out * c) / len
      vertex(radius(y1) * s, y1, radius(y1) * c, nx, ny, nz, k / n, (y1 + h / 2) / h)
      vertex(radius(y0) * s, y0, radius(y0) * c, nx, ny, nz, k / n, (y0 + h / 2) / h)
    }
    for (let k = 0; k < n; k++) {
      const a = first + 2 * k, b = a + 1, c = a + 2, d = a + 3
      if (out === 1) index.push(a, b, c, b, d, c)
      else index.push(a, c, b, b, c, d)
    }
  }
  // an end of the tube at height `y`, facing up (`up` 1) or down: a ring of its wall with the bore open
  const ring = (y: number, up: 1 | -1): void => {
    const first = positions.length / 3
    const outer = outerAt(y), inner = innerAt(y)
    for (let k = 0; k <= n; k++) {
      const s = Math.sin(angle(k)), c = Math.cos(angle(k))
      vertex(outer * s, y, outer * c, 0, up, 0, 0.5 + 0.5 * s, 0.5 + 0.5 * c)
      vertex(inner * s, y, inner * c, 0, up, 0, 0.5 + (0.5 * s * inner) / outer, 0.5 + (0.5 * c * inner) / outer)
    }
    for (let k = 0; k < n; k++) {
      const a = first + 2 * k, b = a + 1, c = a + 2, d = a + 3
      if (up === 1) index.push(a, c, b, b, c, d)
      else index.push(a, b, c, b, d, c)
    }
  }

  /**
   * The broken stretch of the wall, `y0` to `y1`, in fine rows and columns: each face sunk where the craters and the broken edges of the holes take it, open where
   * the two faces meet through the wall. Each side of the tube is its own grid, so its edges stay sharp where nothing is broken.
   */
  const brokenStretch = (y0: number, y1: number): void => {
    const rows = Math.max(1, Math.ceil((y1 - y0) / FINE_ROW))
    const cols = SUB_COLUMNS
    // the blocks a round went through: its entry crater and its exit's scab lie in them, one in each face (a block a charge blew out has the scab of its outer face
    // only, and opens as a blind breach)
    const shot = holes.map((hole) => {
      const faces = craters.filter((c) => Math.abs(turnBetween(c.angle, hole.angle)) * (outerAt(c.y) - wall / 2) <= hole.width / 2 && c.y >= hole.y0 && c.y <= hole.y1).map((c) => c.face)
      return faces.includes(1) && faces.includes(-1)
    })
    const blind = holes.filter((_, i) => !shot[i])
    // how far each face is sunk at a point of the wall (`a` its angle, `y` its height), and whether the wall is open there
    const sunk = (a: number, y: number): { out: number; inn: number; open: boolean; phi: number; frac: number; s: number; y: number; floorOut: number; floorIn: number; gapOut: number; gapIn: number } => {
      const r = outerAt(y) - wall / 2
      const s = a * r
      const noise = grain(s, y, 1)
      // the scab round the breach is looked up from the point moved by a coarse noise (`HOLE_WARP` over `HOLE_WARP_SCALE`), so its reach wanders with the aggregate
      const ws = s + HOLE_WARP * grain(s / HOLE_WARP_SCALE, y / HOLE_WARP_SCALE, 7)
      const wy = y + HOLE_WARP * grain(s / HOLE_WARP_SCALE, y / HOLE_WARP_SCALE, 13)
      const blocks = (list: readonly TubeHole[], ps: number, py: number, kernel: number): number => {
        let sum = 0
        for (const hole of list) {
          const high = hole.y1 - hole.y0
          const across = overlap(turnBetween(ps / r, hole.angle) * r, hole.width, kernel * hole.width)
          if (across > 0) sum += across * overlap(py - (hole.y0 + hole.y1) / 2, high, kernel * high)
        }
        return sum
      }
      // the blocks the world took out round the point: those a round went through (a crater in them) and those that went with no round (a charge, a cut)
      const inHole = (hole: TubeHole): boolean => Math.abs(turnBetween(a, hole.angle)) * r <= hole.width / 2 && y >= hole.y0 && y <= hole.y1
      const goneShot = holes.some((hole, i) => shot[i] && inHole(hole))
      const goneBlind = holes.some((hole, i) => !shot[i] && inHole(hole))
      // the breach of a block no round went through is open only in the blocks gone (CLAUDE.md §12): its edge rounded and torn into them, never past them
      const share = blind.length === 0 ? 0 : Math.min(1, blocks(blind, ws, wy, SPALL_KERNEL) / SPALL_FULL)
      const mask = goneBlind ? blocks(holes, s, y, HOLE_KERNEL) : 0
      const edge = HOLE_EDGE + HOLE_EDGE_NOISE * noise
      // each face's lip, the entry's cone and the exit's flatter scab, wandering with the aggregate: the point stays wall unless it lies deeper in the blocks gone
      // (from the wall still standing, along the wall and up it) than where the two lips meet through the wall
      const lip = (wall * share ** 3) / 2
      const lipOut = lip * (1 + grain(s / HOLE_TEAR_SCALE, y / HOLE_TEAR_SCALE, 71))
      const lipIn = SCAB_WIDER * lip * (1 + grain(s / HOLE_TEAR_SCALE, y / HOLE_TEAR_SCALE, 73))
      const bite = goneBlind && lipOut + lipIn > 0 ? Math.max(0, (lipOut * lipIn) / (lipOut + lipIn) + STONE * share ** 3 * grain(s, y, 79)) : 0
      const torn = bite > 0 && !inBlocks(holes, a, y, r, bite)
      // the wall gives towards a blind breach from both faces: a scab of broken concrete either side, wider than the hole, the deeper the more of the wall round it is gone
      let out = ((wall / 2) * share * SPALL_STEPS) / SPALL_LEVELS
      let inn = out
      // the rounds' craters in each face: each round takes its crater's share of the concrete still there, so the craters of a group dig deeper together than
      // one alone (`keep`: the share of the face's wall left by them; a model of the kit's own, the sources measure one impact); the deepest one alone (`out`, `inn`)
      // is what a lone round breaks
      let keepOut = 1
      let keepIn = 1
      // (the floor of each face there: the deepest a crater over the point is said to go, where its round crushed the concrete)
      let floorOut = Infinity
      let floorIn = Infinity
      // (and how far over that floor the face is, as the crater's bowl falls to it, not where it is cut off at it)
      let gapOut = Infinity
      let gapIn = Infinity
      for (const c of craters) {
        const rf = c.face === 1 ? outerAt(y) : innerAt(y)
        const ds = turnBetween(a, c.angle) * rf, dy = y - c.y
        const rho = Math.hypot(ds, dy)
        if (rho >= c.radius * 1.35) continue
        const reach = craterEdge(c, Math.atan2(dy, ds))
        if (rho >= reach) continue
        const t = rho / reach
        // a crater's floor is rough with the aggregate, its middle as deep as it is said to be and nowhere deeper: an entry and an exit that add up to the wall
        // meet there
        const rough = 1 + 0.2 * t * grain(s, y, c.seed * 97)
        const depth = Math.min(wall, c.depth, c.depth * (1 - t ** 4) * rough)
        // (what it takes from the wall it shares with the others is its cone: the entry's at 45°, the exit's flatter, falling off evenly from its middle to its edge;
        // the cone breaks round the coarse aggregate, so its edge passes either side of a stone by its radius)
        const pds = ds + STONE * grain(s, y, 79), pdy = dy + STONE * grain(s, y, 83)
        const tc = Math.hypot(pds, pdy) / craterEdge(c, Math.atan2(pdy, pds))
        // and each face's lip breaks along the aggregate as a blind breach's does (a coarse noise of its own over `HOLE_TEAR_SCALE`), lobe and notch: the lobe
        // takes the full depth further out, never deeper than the crater is said to be
        const tear = 1 + grain(s / HOLE_TEAR_SCALE, y / HOLE_TEAR_SCALE, c.face === 1 ? 71 : 73)
        const cone = tc >= 1 ? 0 : Math.min(wall, c.depth * Math.min(1, (1 - tc) * tear))
        if (c.face === 1) {
          out = Math.max(out, depth)
          keepOut *= 1 - cone / wall
          floorOut = Math.max(floorOut === Infinity ? 0 : floorOut, Math.min(wall, c.depth))
          gapOut = Math.min(gapOut, Math.min(wall, c.depth) - c.depth * (1 - t ** 4) * rough)
        } else {
          inn = Math.max(inn, depth)
          keepIn *= 1 - cone / wall
          floorIn = Math.max(floorIn === Infinity ? 0 : floorIn, Math.min(wall, c.depth))
          gapIn = Math.min(gapIn, Math.min(wall, c.depth) - c.depth * (1 - t ** 4) * rough)
        }
      }
      // inside a block a round went through, the wall is open where the craters of its rounds meet through it: the edge is their cones' (the entry's at 45°, the
      // exit's wider scab), ragged with the aggregate, wherever they reach in the block; the block at the edge of the breach opens only as far as they do
      const groupOut = wall * (1 - keepOut), groupIn = wall * (1 - keepIn)
      if (goneShot) {
        out = Math.max(out, groupOut)
        inn = Math.max(inn, groupIn)
      }
      // the wall is open where the two faces' cones add up to the wall (or a blind breach's edge passes), and its edge is the line where that passes, wherever it
      // runs between the points of the drawing (`phi`, open past 0): a breach's outline is cut as the flakes' are, not along the cells of the grid
      const phiShot = (out + inn) / wall - 0.98
      const phiBlind = goneBlind ? (torn ? -1e-3 : mask - edge) : -1
      const phi = Math.max(phiShot, phiBlind)
      const open = phi >= 0
      // (where the wall stays, the craters of a group never sink its two faces through each other: they stop a flake short of meeting)
      if (!open && out + inn > wall * 0.96) {
        const fit = (wall * 0.96) / (out + inn)
        out *= fit
        inn *= fit
      }
      return { out, inn, open, phi, frac: out / Math.max(1e-9, out + inn), s, y, floorOut, floorIn, gapOut, gapIn }
    }
    // every point of the stretch, all round (`total` columns, the last side's last column the first side's first): a flake or the breach runs across the sides
    const total = n * cols
    const gi = (i: number, J: number): number => i * total + (((J % total) + total) % total)
    const cells: Array<ReturnType<typeof sunk>> = []
    const rowY = (i: number): number => y0 + ((y1 - y0) * i) / rows
    for (let i = 0; i <= rows; i++) {
      for (let J = 0; J < total; J++) {
        const k = Math.floor(J / cols), t = (J % cols) / cols
        const x = Math.sin(angle(k)) + (Math.sin(angle(k + 1)) - Math.sin(angle(k))) * t, z = Math.cos(angle(k)) + (Math.cos(angle(k + 1)) - Math.cos(angle(k))) * t
        cells.push(sunk(Math.atan2(x, z), rowY(i)))
      }
    }
    /**
     * Each face broken off in flakes. A flake is as thick as the concrete it tears round: from the mortar between the stones (`FLAKE_THIN`, the finest coarse
     * grain) to a whole stone (`AGGREGATE`), each flake its own (`cuts`: the depths they break off at, from the face down), so the steps are of every height, not a
     * staircase, thinnest at the rim. A flake comes off where the face is sunk `FLAKE_LEAST` into it, give or take as much with the aggregate (the fracture
     * between two passes either side of a stone). A flat is at least a stone's radius wide (`FLAKE_WIDE`): where the
     * face falls more than a flake in a stone's radius (near the hole, where the cones are steep) no flat fits, nor over the floor the round crushed, and the face
     * is drawn rough as it is sunk, the stones standing out of it or pulled out by a quarter of their radius; a flat smaller than a stone's face goes with the
     * flat round it.
     */
    const flakesOf = (out: 1 | -1, seed: number) => {
      // (the scab's fracture leaves the face at a grazing angle and turns into the wall towards the hole: its flakes are thinnest at the rim, thicker inward)
      const thicknesses: number[] = []
      for (let k = 1, sum = 0; sum < wall; k++) {
        thicknesses.push(FLAKE_THIN + (AGGREGATE - FLAKE_THIN) * hash1(seed * 131.7 + k * 17.3))
        sum += thicknesses[k - 1]!
      }
      const cuts = [0]
      for (const t of thicknesses.sort((p, q) => p - q)) cuts.push(cuts[cuts.length - 1]! + t)
      const thick = (k: number): number => cuts[Math.min(cuts.length - 1, Math.max(0, k) + 1)]! - cuts[Math.min(cuts.length - 2, Math.max(0, k))]!
      const depth: number[] = cells.map((c) => (out === 1 ? c.out : c.inn))
      // how many flakes down the face is sunk at a point (continuous: `k` and the share of the next one)
      const flakesDown = (d: number): number => {
        let k = 0
        while (k + 2 < cuts.length && cuts[k + 1]! <= d) k++
        return k + Math.min(1.5, (d - cuts[k]!) / (cuts[k + 1]! - cuts[k]!))
      }
      const field: number[] = []
      for (let g = 0; g < cells.length; g++) {
        const f = flakesDown(depth[g]!) + 1 - FLAKE_LEAST + FLAKE_LEAST * grain(cells[g]!.s, cells[g]!.y, seed)
        // (never on a whole level at a point of the drawing: each flake's outline crosses between them)
        field.push(Math.abs(f - Math.round(f)) < 1e-7 ? Math.round(f) + (f >= Math.round(f) ? 1e-7 : -1e-7) : f)
      }
      // where a flat fits (`rho` past 0): the face falls less than the flake there in a stone's width, and the point lies more than the thinnest flake above the
      // floor the round crushed; the line where that passes is cut through the triangles as the flakes' outlines are
      const rho: number[] = []
      for (let i = 0; i <= rows; i++) {
        const below = Math.max(0, i - 1), above = Math.min(rows, i + 1)
        const ds = ((out === 1 ? outerAt(rowY(i)) : innerAt(rowY(i))) * Math.PI * 2) / total
        for (let J = 0; J < total; J++) {
          const g = gi(i, J)
          const along = (depth[gi(i, J + 1)]! - depth[gi(i, J - 1)]!) / (2 * ds)
          const up = (depth[gi(above, J)]! - depth[gi(below, J)]!) / (rowY(above) - rowY(below))
          // (the thickness of the flake there, from one flake's to the next's as the face sinks, so the line runs on through the levels)
          const x = flakesDown(depth[g]!) - 0.5, k = Math.floor(x)
          const tau = thick(k) + (thick(k + 1) - thick(k)) * (x - k)
          const c = cells[g]!
          const floor = Math.min(out === 1 ? c.gapOut : c.gapIn, (out === 1 ? c.floorOut : c.floorIn) - depth[g]!) - FLAKE_THIN
          const r = Math.min(tau - Math.hypot(along, up) * FLAKE_WIDE, floor)
          rho.push(Math.abs(r) < 1e-12 ? 1e-12 : r)
        }
      }
      const flat = cells.map((c, g) => !c.open && rho[g]! > 0)
      // the face where no flat fits, as it is drawn: rough with the stones standing out of it or pulled out of it by up to a quarter of their radius, never under
      // the floor the round crushed: a stone that would be pulled out under it stands out of it as much
      const rough = cells.map((c, g) => {
        const floor = out === 1 ? c.floorOut : c.floorIn
        const d = depth[g]! + (STONE / 4) * grain(c.s, c.y, seed + 2)
        return Math.max(0, d > floor ? 2 * floor - d : d)
      })
      return { cuts, field, flat, rho, depth, rough }
    }
    const fout = flakesOf(1, 41), fin = flakesOf(-1, 43)
    const onFlat = (fl: ReturnType<typeof flakesOf>, g: number): number => fl.cuts[Math.max(0, Math.floor(fl.field[g]!))]!
    // the two faces' flakes never meet through the wall where the world kept it: where they would, both faces are drawn as they are sunk, not in flats
    const meets = (g: number): boolean => (fout.flat[g] ? onFlat(fout, g) : cells[g]!.out) + (fin.flat[g] ? onFlat(fin, g) : cells[g]!.inn) >= wall * 0.96
    for (let g = 0; g < cells.length; g++) {
      // (the stones pulled out of the two rough faces never meet through the wall the world kept)
      const both = fout.rough[g]! + fin.rough[g]!
      if (!cells[g]!.open && both > wall * 0.96) {
        fout.rough[g] = (fout.rough[g]! * wall * 0.96) / both
        fin.rough[g] = (fin.rough[g]! * wall * 0.96) / both
      }
      if (meets(g)) {
        for (const fl of [fout, fin]) {
          fl.flat[g] = false
          fl.rho[g] = -Math.abs(fl.rho[g]!)
        }
      }
    }
    // a flat smaller than a stone's face goes with the flat round it (or is drawn rough, with no flat round it): the points of a flat joined along the triangles
    const neighbours = (g: number): number[] => {
      const i = Math.floor(g / total), J = g % total
      return [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1]].filter(([di]) => i + di! >= 0 && i + di! <= rows).map(([di, dj]) => gi(i + di!, J + dj!))
    }
    const least = Math.ceil((Math.PI * STONE ** 2) / ((((outerAt(0) - wall / 2) * Math.PI * 2) / total) * ((y1 - y0) / rows)))
    for (const fl of [fout, fin]) {
      for (let pass = 0; pass < 4; pass++) {
        const seen = new Uint8Array(cells.length)
        let merged = false
        for (let g0 = 0; g0 < cells.length; g0++) {
          if (seen[g0] || !fl.flat[g0]) continue
          const level = Math.floor(fl.field[g0]!)
          const part = [g0]
          seen[g0] = 1
          const round = new Map<number, number>()
          for (let w = 0; w < part.length; w++) {
            for (const e of neighbours(part[w]!)) {
              if (!fl.flat[e]) continue
              const le = Math.floor(fl.field[e]!)
              if (le !== level) round.set(le, (round.get(le) ?? 0) + 1)
              else if (!seen[e]) {
                seen[e] = 1
                part.push(e)
              }
            }
          }
          if (part.length >= least) continue
          merged = true
          const to = [...round.entries()].sort((p, q) => q[1] - p[1])[0]?.[0]
          for (const g of part) {
            if (to === undefined) {
              fl.flat[g] = false
              fl.rho[g] = -Math.abs(fl.rho[g]!)
            } else fl.field[g] = to + 0.5
          }
        }
        if (!merged) break
      }
    }
    const at = (i: number, j: number): number => i * (cols + 1) + j
    for (let k = 0; k < n; k++) {
      const s0 = Math.sin(angle(k)), c0 = Math.cos(angle(k)), s1 = Math.sin(angle(k + 1)), c1 = Math.cos(angle(k + 1))
      const outer: Array<[number, number, number]> = []
      const inner: Array<[number, number, number]> = []
      const open: boolean[] = []
      const phi: number[] = []
      const frac: number[] = []
      // each point of the grid on the side's flat face (`x`, `z` a share of the radius, `u` across the side), each face's field of flakes there and whether it
      // lies on a flat there
      const base: Array<readonly [number, number, number, number]> = []
      // the side's own share of each face's flakes (`local`: its points, numbered as the side's grid)
      const local: number[] = []
      for (let i = 0; i <= rows; i++) {
        const y = rowY(i)
        for (let j = 0; j <= cols; j++) {
          // a point of the side's flat face, as the plain wall is drawn (on the chord between its corners, `x`, `z` a share of the radius)
          const t = j / cols
          const x = s0 + (s1 - s0) * t, z = c0 + (c1 - c0) * t
          const g = gi(i, k * cols + j)
          const cut = cells[g]!
          // open: both faces end on one line through the wall, where the two cones met; on a flat, each face on its flat
          const meet = outerAt(y) - wall * cut.frac
          const po = cut.open ? meet : outerAt(y) - (fout.flat[g] ? onFlat(fout, g) : fout.rough[g]!)
          const pi = cut.open ? meet : innerAt(y) + (fin.flat[g] ? onFlat(fin, g) : fin.rough[g]!)
          outer.push([x * po, y, z * po])
          inner.push([x * pi, y, z * pi])
          open.push(cut.open)
          phi.push(cut.phi)
          frac.push(cut.frac)
          base.push([x, y, z, t])
          local.push(g)
        }
      }
      // the normal of the side's flat face, leaning by the taper
      const slope = (outerAt(-h / 2) - outerAt(h / 2)) / h
      const m = Math.hypot((s0 + s1) / 2, (c0 + c1) / 2)
      const ux = (s0 + s1) / 2 / m, uz = (c0 + c1) / 2 / m
      const tilt = Math.hypot(1, slope * m)
      /**
       * A point of a face: where it is (`b` on the side's flat face, a share of the radius), its `u` across the side, the flat it lies on (-1: as the face is sunk
       * there, off the flats), the line of flakes it lies on (0: none), and what names it.
       */
      interface Point {
        readonly p: readonly [number, number, number]
        readonly b: readonly number[]
        readonly u: number
        readonly flat: number
        readonly cut: number
        readonly key: string
      }
      /** A point of a triangle of the grid, where a flat may lie: its place, its field of flakes, and the edge of the grid it lies on (`on`, its two ends; none inside). */
      interface Spot {
        readonly b: readonly number[]
        readonly u: number
        readonly f: number
        readonly on: readonly number[]
        readonly key: string
      }
      // the points of a face (`grid`, `fl` its flakes, outward or into the bore): its grid's own, where its lines of flakes cross the grid's edges, the steps of its
      // outline along an edge, where a flat stops fitting, and where the breach's edge passes
      const pointsOf = (grid: ReadonlyArray<readonly [number, number, number]>, fl: ReturnType<typeof flakesOf>, out: 1 | -1) => {
        const field = (g: number): number => fl.field[local[g]!]!
        const flakes = (g: number): boolean => fl.flat[local[g]!]!
        const rho = (g: number): number => fl.rho[local[g]!]!
        const depth = (g: number): number => fl.rough[local[g]!]!
        const at = (b: readonly number[], flat: number): [number, number, number] => {
          const radius = out === 1 ? outerAt(b[1]!) - fl.cuts[flat]! : innerAt(b[1]!) + fl.cuts[flat]!
          return [b[0]! * radius, b[1]!, b[2]! * radius]
        }
        const lerp = (A: readonly number[], B: readonly number[], t: number): [number, number, number] => [A[0]! + (B[0]! - A[0]!) * t, A[1]! + (B[1]! - A[1]!) * t, A[2]! + (B[2]! - A[2]!) * t]
        const corner = (g: number): Point => ({ p: grid[g]!, b: base[g]!, u: base[g]![3], flat: flakes(g) ? Math.floor(field(g)) : -1, cut: 0, key: `${g}` })
        const spot = (g: number): Spot => ({ b: base[g]!, u: base[g]![3], f: field(g), on: [g], key: `${g}` })
        // a spot on the flat `flat` (a point of the grid as it is drawn)
        const spotOn = (A: Spot, flat: number): Point => (A.on.length === 1 ? corner(A.on[0]!) : { p: at(A.b, flat), b: A.b, u: A.u, flat, cut: 0, key: A.key })
        // the same point on another flat (the foot of a riser under it)
        const onFlat = (X: Point, flat: number): Point => ({ ...X, p: at(X.b, flat), flat })
        // where the face's field passes the whole level `cut` between two spots (found the same from either side: an edge of the grid by its two ends, a line inside a
        // triangle by its ends' names), on the flat `flat` either side of it
        const crossing = (A: Spot, B: Spot, cut: number, flat: number): Point => {
          const ends = [...new Set([...A.on, ...B.on])]
          if (ends.length === 2) return cross(ends[0]!, ends[1]!, cut, flat)
          const [P, Q] = A.key < B.key ? [A, B] : [B, A]
          const t = (cut - P.f) / (Q.f - P.f)
          const b = lerp(P.b, Q.b, t)
          return { p: at(b, flat), b, u: P.u + (Q.u - P.u) * t, flat, cut, key: `${P.key}|${Q.key}:${cut}` }
        }
        // where the face's field passes the whole level `cut` between the points `g` and `e` of the grid (found the same from either triangle of the edge)
        const cross = (g: number, e: number, cut: number, flat: number): Point => {
          const a = Math.min(g, e), b = Math.max(g, e)
          const t = (cut - field(a)) / (field(b) - field(a))
          const q = lerp(base[a]!, base[b]!, t)
          return { p: at(q, flat), b: q, u: base[a]![3] + (base[b]![3] - base[a]![3]) * t, flat, cut, key: `${a}:${b}:${cut}` }
        }
        // the steps of the outline from one spot to another, past the first: where the field between them passes a whole level, a step down or up
        const stepsBetween = (A: Spot, B: Spot): Point[] => {
          const lines: number[] = []
          for (let cut = Math.floor(Math.min(A.f, B.f)) + 1; cut <= Math.floor(Math.max(A.f, B.f)); cut++) lines.push(cut)
          if (B.f < A.f) lines.reverse()
          return lines.flatMap((cut) => (B.f > A.f ? [crossing(A, B, cut, cut - 1), crossing(A, B, cut, cut)] : [crossing(A, B, cut, cut), crossing(A, B, cut, cut - 1)]))
        }
        // where a flat stops fitting between the points `g` and `o` of the grid (one on a flat, the other not): the spot, and the face there on its flat and as sunk
        const edgeOfFlat = (g: number, o: number): { spot: Spot; flat: Point; rough: Point } => {
          const a = Math.min(g, o), b = Math.max(g, o)
          const t = rho(a) / (rho(a) - rho(b))
          const q = lerp(base[a]!, base[b]!, t)
          const u = base[a]![3] + (base[b]![3] - base[a]![3]) * t
          const f = field(a) + (field(b) - field(a)) * t
          const d = depth(a) + (depth(b) - depth(a)) * t
          const radius = out === 1 ? outerAt(q[1]) - d : innerAt(q[1]) + d
          const key = `r${a}:${b}`
          const spotAt: Spot = { b: q, u, f, on: [a, b], key }
          return { spot: spotAt, flat: { p: at(q, Math.floor(f)), b: q, u, flat: Math.floor(f), cut: 0, key }, rough: { p: [q[0] * radius, q[1], q[2] * radius], b: q, u, flat: -1, cut: 0, key: `${key}~` } }
        }
        // where the edge from the point `g` to `o` passes the breach's edge (one open, the other not): both faces end there, on the line where their cones met
        const rim = (g: number, o: number): Point => {
          const a = Math.min(g, o), b = Math.max(g, o)
          const t = phi[a]! / (phi[a]! - phi[b]!)
          const q = lerp(base[a]!, base[b]!, t)
          const radius = outerAt(q[1]) - wall * (frac[a]! + (frac[b]! - frac[a]!) * t)
          return { p: [q[0] * radius, q[1], q[2] * radius], b: q, u: base[a]![3] + (base[b]![3] - base[a]![3]) * t, flat: -1, cut: 0, key: `o${a}:${b}` }
        }
        // the face's outline along the edge from `g` to `o`, `g` itself first where the wall stays there
        const along = (g: number, o: number): Point[] => {
          if (open[g]) return open[o] ? [] : [rim(g, o)]
          if (open[o]) return [corner(g), rim(g, o)]
          if (flakes(g) && flakes(o)) return [corner(g), ...stepsBetween(spot(g), spot(o))]
          if (!flakes(g) && !flakes(o)) return [corner(g)]
          const x = edgeOfFlat(g, o)
          return flakes(g) ? [corner(g), ...stepsBetween(spot(g), x.spot), x.flat, x.rough] : [corner(g), x.rough, x.flat, ...stepsBetween(x.spot, spot(o))]
        }
        return { corner, spot, spotOn, crossing, onFlat, stepsBetween, edgeOfFlat, along, flakes }
      }
      const face = (grid: ReadonlyArray<readonly [number, number, number]>, fl: ReturnType<typeof flakesOf>, out: 1 | -1): void => {
        const fx = (out * ux) / tilt, fy = (out * slope * m) / tilt, fz = (out * uz) / tilt
        const rl = Math.hypot(1, slope)
        // the normal the plain wall is shaded with at a point (`side`: round, leaning by the taper)
        const round = (p: readonly number[]): [number, number, number] => {
          const across = Math.hypot(p[0]!, p[2]!) || 1
          return [(out * p[0]!) / across / rl, (out * slope) / rl, (out * p[2]!) / across / rl]
        }
        const { corner, spot, spotOn, crossing, onFlat, stepsBetween, edgeOfFlat, along, flakes } = pointsOf(grid, fl, out)
        const uvOf = (q: Point): [number, number] => [(k + q.u) / n, (q.p[1] + h / 2) / h]
        // a flat's points are shared by the triangles of that flat, shaded as the plain wall round it (no band of another tone)
        const shared = new Map<string, number>()
        const flatVertex = (q: Point): number => {
          const name = `${q.key}/${q.flat}`
          let v = shared.get(name)
          if (v === undefined) {
            const [nx, ny, nz] = round(q.p)
            v = vertex(q.p[0], q.p[1], q.p[2], nx, ny, nz, ...uvOf(q))
            shared.set(name, v)
          }
          return v
        }
        // a convex piece of a flat, its points in the order its triangle is laid
        const flatPiece = (poly: readonly Point[]): void => {
          for (let w = 1; w + 1 < poly.length; w++) index.push(flatVertex(poly[0]!), flatVertex(poly[w]!), flatVertex(poly[w + 1]!))
        }
        // a broken face between flats (the riser of a flake, the face falling into the opening, the rough face where no flat fits) is a facet of its own: shaded by
        // its own slope, sharp against the flats either side (a normal shared with them would smear the step into a grey blur over the rows round it)
        const facet = (P: Point, Q: Point, R: Point): void => {
          const e1x = Q.p[0] - P.p[0], e1y = Q.p[1] - P.p[1], e1z = Q.p[2] - P.p[2]
          const e2x = R.p[0] - P.p[0], e2y = R.p[1] - P.p[1], e2z = R.p[2] - P.p[2]
          let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x
          const len = Math.hypot(nx, ny, nz)
          if (len < 1e-14) return
          nx /= len
          ny /= len
          nz /= len
          // bent by what the plain wall's round normal bends the side's flat one, so a facet shades as its slope on the round wall
          const rn = round([(P.p[0] + Q.p[0] + R.p[0]) / 3, 0, (P.p[2] + Q.p[2] + R.p[2]) / 3])
          nx += rn[0] - fx
          ny += rn[1] - fy
          nz += rn[2] - fz
          const bent = Math.hypot(nx, ny, nz) || 1
          for (const X of [P, Q, R]) index.push(vertex(X.p[0], X.p[1], X.p[2], nx / bent, ny / bent, nz / bent, ...uvOf(X)))
        }
        const fan = (ring: readonly Point[], from: number): void => {
          const f = [...ring.slice(from), ...ring.slice(0, from)]
          for (let w = 1; w + 1 < f.length; w++) facet(f[0]!, f[w]!, f[w + 1]!)
        }
        // the flats of a convex piece of a triangle where flats fit (its spots in the order the triangle is laid): cut along the lines where the field passes a whole
        // level, each piece on its flat, and between two flats the riser where the flake broke off (the line runs between the points of the grid, as the fracture
        // does, not along their rows and columns)
        const flats = (spots: readonly Spot[]): void => {
          const f = spots.map((q) => q.f)
          const lo = Math.floor(Math.min(...f)), hi = Math.floor(Math.max(...f))
          for (let lv = lo; lv <= hi; lv++) {
            const poly: Point[] = []
            for (let e = 0; e < spots.length; e++) {
              const A = spots[e]!, B = spots[(e + 1) % spots.length]!
              if (A.f >= lv && A.f < lv + 1) poly.push(spotOn(A, lv))
              const cuts = [lv, lv + 1].filter((cut) => (A.f - cut) * (B.f - cut) < 0)
              if (B.f < A.f) cuts.reverse()
              for (const cut of cuts) poly.push(crossing(A, B, cut, lv))
            }
            if (poly.length >= 3) flatPiece(poly)
            // the riser down to the next flat, under the line where this flat ends (laid against this flat's edge along it)
            for (let w = 0; w < poly.length; w++) {
              const X = poly[w]!, Y = poly[(w + 1) % poly.length]!
              if (X.cut !== lv + 1 || Y.cut !== lv + 1) continue
              const Xd = onFlat(X, lv + 1), Yd = onFlat(Y, lv + 1)
              facet(Y, X, Xd)
              facet(Y, Xd, Yd)
            }
          }
        }
        for (let i = 0; i < rows; i++) {
          for (let j = 0; j < cols; j++) {
            // top-left, bottom-left, top-right, bottom-right, as `side` lays a band; a triangle wholly where the wall is open is not drawn
            const a = at(i + 1, j), b = at(i, j), c = at(i + 1, j + 1), d = at(i, j + 1)
            const tri = (p: number, q: number, r: number): void => {
              if (open[p] && open[q] && open[r]) return
              const corners = out === 1 ? [p, q, r] : [p, r, q]
              const closed = corners.every((g) => !open[g])
              const onFlats = corners.filter((g) => flakes(g)).length
              if (closed && onFlats === 3) {
                flats(corners.map(spot))
                return
              }
              if (closed && onFlats > 0) {
                // part on flats, part rough: the triangle cut where a flat stops fitting; the flats on their side, the rough face on the other, and the riser
                // between the flat's edge and the rough face along that line
                const flatSide: Spot[] = []
                const rough: Point[] = []
                let leave: ReturnType<typeof edgeOfFlat> | null = null
                let enter: ReturnType<typeof edgeOfFlat> | null = null
                for (let e = 0; e < 3; e++) {
                  const g = corners[e]!, o = corners[(e + 1) % 3]!
                  if (flakes(g)) flatSide.push(spot(g))
                  else rough.push(corner(g))
                  if (flakes(g) === flakes(o)) continue
                  const x = edgeOfFlat(g, o)
                  if (flakes(g)) {
                    flatSide.push(x.spot)
                    enter = x
                    rough.push(x.rough)
                  } else {
                    leave = x
                    rough.push(x.rough)
                    flatSide.push(x.spot)
                  }
                }
                flats(flatSide)
                fan(rough, 0)
                if (leave && enter) fan([enter.rough, leave.rough, leave.flat, ...stepsBetween(leave.spot, enter.spot), enter.flat], 0)
                return
              }
              // a triangle with a point off the flats (sunk as it is, or open): a fan of facets from that point (or from where its edge meets the breach's) to its
              // outline, which steps where an edge between two points in flats crosses a line of flakes (as the triangle beside it does) and ends on the breach's edge
              const ring: Point[] = []
              for (let e = 0; e < 3; e++) ring.push(...along(corners[e]!, corners[(e + 1) % 3]!))
              fan(ring, Math.max(0, ring.findIndex((q) => q.flat < 0)))
            }
            tri(a, b, c)
            tri(b, d, c)
          }
        }
      }
      face(outer, fout, 1)
      face(inner, fin, -1)
      // an end of the tube inside the broken stretch: the ring of the wall between the two faces, where they have not met, its edges stepping as each face's
      // outline does there (the face's flakes cross the end where they cross its last row)
      const end = (i: number, up: 1 | -1): void => {
        const rim = outerAt(i === 0 ? y0 : y1)
        const faces = [pointsOf(outer, fout, 1), pointsOf(inner, fin, -1)]
        const cap = (P: Point, Q: Point, R: Point): void => {
          // laid facing up (or down) whichever way round the three come
          const turn = (Q.p[2] - P.p[2]) * (R.p[0] - P.p[0]) - (Q.p[0] - P.p[0]) * (R.p[2] - P.p[2])
          for (const X of turn * up >= 0 ? [P, Q, R] : [P, R, Q]) index.push(vertex(X.p[0], X.p[1], X.p[2], 0, up, 0, 0.5 + (0.5 * X.p[0]) / rim, 0.5 + (0.5 * X.p[2]) / rim))
        }
        for (let j = 0; j < cols; j++) {
          const g = at(i, j), o = at(i, j + 1)
          if (open[g] && open[o]) continue
          // the two faces' outlines across the side, zipped together along it
          const [O, Q] = faces.map((f) => [...f.along(g, o), ...(open[o] ? [] : [f.corner(o)])]) as [Point[], Point[]]
          let a = 0, b = 0
          while (a < O.length - 1 || b < Q.length - 1) {
            if (b === Q.length - 1 || (a < O.length - 1 && O[a + 1]!.u <= Q[b + 1]!.u)) {
              cap(O[a]!, O[a + 1]!, Q[b]!)
              a++
            } else {
              cap(O[a]!, Q[b + 1]!, Q[b]!)
              b++
            }
          }
        }
      }
      if (y1 >= h / 2 - 1e-6) end(rows, 1)
      if (y0 <= -h / 2 + 1e-6) end(0, -1)
    }
  }

  // the stretch the breaks reach, padded so its seam with the plain wall lies where nothing is broken
  let lo = Infinity, hi = -Infinity
  for (const hole of holes) {
    // (the scab round a hole reaches half its blur past the hole's middle, moved by the edge's noise)
    const pad = (SPALL_KERNEL / 2) * Math.max(hole.width, hole.y1 - hole.y0) + HOLE_WARP
    lo = Math.min(lo, hole.y0 - pad)
    hi = Math.max(hi, hole.y1 + pad)
  }
  for (const c of craters) {
    lo = Math.min(lo, c.y - FINE_PAD * c.radius)
    hi = Math.max(hi, c.y + FINE_PAD * c.radius)
  }
  lo = Math.max(-h / 2, lo)
  hi = Math.min(h / 2, hi)
  if (!(hi > lo)) {
    side(1, -h / 2, h / 2)
    side(-1, -h / 2, h / 2)
    ring(h / 2, 1)
    ring(-h / 2, -1)
  } else {
    if (lo > -h / 2 + 1e-6) {
      side(1, -h / 2, lo)
      side(-1, -h / 2, lo)
      ring(-h / 2, -1)
    }
    if (hi < h / 2 - 1e-6) {
      side(1, hi, h / 2)
      side(-1, hi, h / 2)
      ring(h / 2, 1)
    }
    brokenStretch(lo, hi)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  const offset = tube.offset ?? 0
  if (offset !== 0) geometry.translate(0, offset, 0)
  const data: TubeData = { radiusTop: rt, radiusBottom: rb, height: h, segments: n, wall, ...(offset !== 0 ? { offset } : {}), ...(holes.length > 0 || craters.length > 0 ? { gaps: { holes: [...holes], craters: [...craters] } } : {}) }
  geometry.userData.tube = data
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
