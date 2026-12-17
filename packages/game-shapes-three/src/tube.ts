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
 * Concrete spalls in flakes: every sunk face (a crater, the scab round a breach) is drawn in flats `wall / 2 / SPALL_LEVELS` apart, each flat's outline where the
 * face is sunk `FLAKE_LEAST` of a level past the flat above it, give or take as much with the aggregate: the broken face is relief in steps of concrete torn off,
 * each step's edge running as the fracture does, not a smooth bowl that reads as a grey blur nor a staircase along the drawing's grid.
 */
const SPALL_LEVELS = 4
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
    const sunk = (a: number, y: number): { out: number; inn: number; open: boolean; fo: number; fi: number; flakes: boolean } => {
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
        } else {
          inn = Math.max(inn, depth)
          keepIn *= 1 - cone / wall
        }
      }
      // inside a block a round went through, the wall is open where the craters of its rounds meet through it: the edge is their cones' (the entry's at 45°, the
      // exit's wider scab), ragged with the aggregate, wherever they reach in the block; the block at the edge of the breach opens only as far as they do
      const groupOut = wall * (1 - keepOut), groupIn = wall * (1 - keepIn)
      if (goneShot) {
        out = Math.max(out, groupOut)
        inn = Math.max(inn, groupIn)
      }
      const open = (mask >= edge && !torn) || out + inn >= wall * 0.98
      // (where the wall stays, the craters of a group never sink its two faces through each other: they stop a flake short of meeting)
      if (!open && out + inn > wall * 0.96) {
        const fit = (wall * 0.96) / (out + inn)
        out *= fit
        inn *= fit
      }
      // the faces broken off in flakes: each sunk face is cut into flats a level apart along the lines where a field of its depth, wandering with the aggregate
      // (its own for each face), passes a whole level; the outline of a flake is that line, wherever it runs between the points of the drawing
      const level = wall / 2 / SPALL_LEVELS
      // (a flake comes off where the face is sunk past `FLAKE_LEAST` of a level, give or take as much by the aggregate: nothing comes off where the face is not
      // sunk, and no flat lies a whole level under the face it was broken from)
      const field = (d: number, seed: number): number => {
        const f = d / level + 1 - FLAKE_LEAST + FLAKE_LEAST * grain(s, y, seed)
        // (never on a whole level at a point of the drawing: each flake's outline crosses between them)
        return Math.abs(f - Math.round(f)) < 1e-7 ? Math.round(f) + (f >= Math.round(f) ? 1e-7 : -1e-7) : f
      }
      const fo = field(out, 41), fi = field(inn, 43)
      // the two faces' flakes never meet through the wall where the world kept it: where they would, the face is drawn as it is sunk, not in flats
      const flakes = !open && level * Math.floor(fo + fi) < wall * 0.96
      return { out, inn, open, fo, fi, flakes }
    }
    const at = (i: number, j: number): number => i * (cols + 1) + j
    for (let k = 0; k < n; k++) {
      const s0 = Math.sin(angle(k)), c0 = Math.cos(angle(k)), s1 = Math.sin(angle(k + 1)), c1 = Math.cos(angle(k + 1))
      const level = wall / 2 / SPALL_LEVELS
      const outer: Array<[number, number, number]> = []
      const inner: Array<[number, number, number]> = []
      const open: boolean[] = []
      // each point of the grid on the side's flat face (`x`, `z` a share of the radius, `u` across the side), each face's field of flakes there, and whether its
      // faces are drawn in flats there
      const base: Array<readonly [number, number, number, number]> = []
      const fieldOut: number[] = []
      const fieldIn: number[] = []
      const flakes: boolean[] = []
      for (let i = 0; i <= rows; i++) {
        const y = y0 + ((y1 - y0) * i) / rows
        for (let j = 0; j <= cols; j++) {
          // a point of the side's flat face, as the plain wall is drawn (on the chord between its corners, `x`, `z` a share of the radius)
          const t = j / cols
          const x = s0 + (s1 - s0) * t, z = c0 + (c1 - c0) * t
          const cut = sunk(Math.atan2(x, z), y)
          // open: both faces end on one line through the wall, where the two cones met; in flats, each face on its flat
          const meet = outerAt(y) - (wall * cut.out) / Math.max(1e-9, cut.out + cut.inn)
          const po = cut.open ? meet : outerAt(y) - (cut.flakes ? level * Math.floor(cut.fo) : cut.out)
          const pi = cut.open ? meet : innerAt(y) + (cut.flakes ? level * Math.floor(cut.fi) : cut.inn)
          outer.push([x * po, y, z * po])
          inner.push([x * pi, y, z * pi])
          open.push(cut.open)
          base.push([x, y, z, t])
          fieldOut.push(cut.fo)
          fieldIn.push(cut.fi)
          flakes.push(cut.flakes)
        }
      }
      // the normal of the side's flat face, leaning by the taper
      const slope = (outerAt(-h / 2) - outerAt(h / 2)) / h
      const m = Math.hypot((s0 + s1) / 2, (c0 + c1) / 2)
      const ux = (s0 + s1) / 2 / m, uz = (c0 + c1) / 2 / m
      const tilt = Math.hypot(1, slope * m)
      /** A point of a face: where it is, its `u` across the side, the flat it lies on (-1: as the face is sunk there, off the flats), the line of flakes it lies on (0: none), and what names it. */
      interface Point {
        readonly p: readonly [number, number, number]
        readonly u: number
        readonly flat: number
        readonly cut: number
        readonly key: string
      }
      // the points of a face (`grid`, its field of flakes, outward or into the bore): its grid's own, where its lines of flakes cross the grid's edges, and the steps
      // of its outline along an edge
      const pointsOf = (grid: ReadonlyArray<readonly [number, number, number]>, field: readonly number[], out: 1 | -1) => {
        const corner = (g: number): Point => ({ p: grid[g]!, u: base[g]![3], flat: flakes[g] ? Math.floor(field[g]!) : -1, cut: 0, key: `${g}` })
        // where the face's field passes the whole level `cut` between the points `g` and `e` of the grid (found the same from either triangle of the edge), on the
        // flat `flat` either side of it
        const cross = (g: number, e: number, cut: number, flat: number): Point => {
          const a = Math.min(g, e), b = Math.max(g, e)
          const t = (cut - field[a]!) / (field[b]! - field[a]!)
          const A = base[a]!, B = base[b]!
          const x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t, z = A[2] + (B[2] - A[2]) * t
          const radius = out === 1 ? outerAt(y) - level * flat : innerAt(y) + level * flat
          return { p: [x * radius, y, z * radius], u: A[3] + (B[3] - A[3]) * t, flat, cut, key: `${a}:${b}:${cut}` }
        }
        // the face's outline from the point `g` of the grid to `o`, past `g`: where the edge between two points in flats crosses a line of flakes, a step down or up
        // (the same from every triangle of the edge and from the end of the tube)
        const steps = (g: number, o: number): Point[] => {
          if (!flakes[g] || !flakes[o]) return []
          const fg = field[g]!, fe = field[o]!
          const cuts: number[] = []
          for (let cut = Math.floor(Math.min(fg, fe)) + 1; cut <= Math.floor(Math.max(fg, fe)); cut++) cuts.push(cut)
          if (fe < fg) cuts.reverse()
          return cuts.flatMap((cut) => (fe > fg ? [cross(g, o, cut, cut - 1), cross(g, o, cut, cut)] : [cross(g, o, cut, cut), cross(g, o, cut, cut - 1)]))
        }
        return { corner, cross, steps }
      }
      const face = (grid: ReadonlyArray<readonly [number, number, number]>, field: readonly number[], out: 1 | -1): void => {
        const fx = (out * ux) / tilt, fy = (out * slope * m) / tilt, fz = (out * uz) / tilt
        const rl = Math.hypot(1, slope)
        // the normal the plain wall is shaded with at a point (`side`: round, leaning by the taper)
        const round = (p: readonly number[]): [number, number, number] => {
          const across = Math.hypot(p[0]!, p[2]!) || 1
          return [(out * p[0]!) / across / rl, (out * slope) / rl, (out * p[2]!) / across / rl]
        }
        const { corner, cross, steps } = pointsOf(grid, field, out)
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
        // a broken face between flats (the riser of a flake, or the face falling into the opening) is a facet of its own: shaded by its own slope, sharp against
        // the flats either side (a normal shared with them would smear the step into a grey blur over the rows round it)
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
        for (let i = 0; i < rows; i++) {
          for (let j = 0; j < cols; j++) {
            // top-left, bottom-left, top-right, bottom-right, as `side` lays a band; a triangle wholly where the wall is open is not drawn
            const a = at(i + 1, j), b = at(i, j), c = at(i + 1, j + 1), d = at(i, j + 1)
            const tri = (p: number, q: number, r: number): void => {
              if (open[p] && open[q] && open[r]) return
              const corners = out === 1 ? [p, q, r] : [p, r, q]
              if (corners.every((g) => flakes[g])) {
                // in flats: the triangle cut along the lines where the field passes a whole level, each piece on its flat, and between two flats the riser where
                // the flake broke off (the line runs between the points of the grid, as the fracture does, not along their rows and columns)
                const f = corners.map((g) => field[g]!)
                const lo = Math.floor(Math.min(...f)), hi = Math.floor(Math.max(...f))
                for (let lv = lo; lv <= hi; lv++) {
                  const poly: Point[] = []
                  for (let e = 0; e < 3; e++) {
                    const g = corners[e]!, o = corners[(e + 1) % 3]!
                    const fg = field[g]!, fe = field[o]!
                    if (fg >= lv && fg < lv + 1) poly.push(corner(g))
                    const cuts = [lv, lv + 1].filter((cut) => (fg - cut) * (fe - cut) < 0)
                    if (fe < fg) cuts.reverse()
                    for (const cut of cuts) poly.push(cross(g, o, cut, lv))
                  }
                  if (poly.length >= 3) flatPiece(poly)
                  // the riser down to the next flat, under the line where this flat ends (laid against this flat's edge along it)
                  for (let w = 0; w < poly.length; w++) {
                    const X = poly[w]!, Y = poly[(w + 1) % poly.length]!
                    if (X.cut !== lv + 1 || Y.cut !== lv + 1) continue
                    const [xa, xb] = X.key.split(':').map(Number) as [number, number]
                    const [ya, yb] = Y.key.split(':').map(Number) as [number, number]
                    const Xd = cross(xa, xb, lv + 1, lv + 1), Yd = cross(ya, yb, lv + 1, lv + 1)
                    facet(Y, X, Xd)
                    facet(Y, Xd, Yd)
                  }
                }
                return
              }
              // a triangle with a point off the flats (open, or sunk as it is): a fan of facets from that point to its outline, which steps where an edge between two
              // points in flats crosses a line of flakes (as the triangle beside it does)
              const ring: Point[] = []
              for (let e = 0; e < 3; e++) {
                const g = corners[e]!, o = corners[(e + 1) % 3]!
                ring.push(corner(g), ...steps(g, o))
              }
              const apex = ring.findIndex((q) => q.flat < 0)
              const fan = [...ring.slice(apex), ...ring.slice(0, apex)]
              for (let w = 1; w + 1 < fan.length; w++) facet(fan[0]!, fan[w]!, fan[w + 1]!)
            }
            tri(a, b, c)
            tri(b, d, c)
          }
        }
      }
      face(outer, fieldOut, 1)
      face(inner, fieldIn, -1)
      // an end of the tube inside the broken stretch: the ring of the wall between the two faces, where they have not met, its edges stepping as each face's
      // outline does there (the face's flakes cross the end where they cross its last row)
      const end = (i: number, up: 1 | -1): void => {
        const rim = outerAt(i === 0 ? y0 : y1)
        const faces = [pointsOf(outer, fieldOut, 1), pointsOf(inner, fieldIn, -1)]
        const cap = (P: Point, Q: Point, R: Point): void => {
          // laid facing up (or down) whichever way round the three come
          const turn = (Q.p[2] - P.p[2]) * (R.p[0] - P.p[0]) - (Q.p[0] - P.p[0]) * (R.p[2] - P.p[2])
          for (const X of turn * up >= 0 ? [P, Q, R] : [P, R, Q]) index.push(vertex(X.p[0], X.p[1], X.p[2], 0, up, 0, 0.5 + (0.5 * X.p[0]) / rim, 0.5 + (0.5 * X.p[2]) / rim))
        }
        for (let j = 0; j < cols; j++) {
          const g = at(i, j), o = at(i, j + 1)
          if (open[g] && open[o]) continue
          // the two faces' outlines across the side, zipped together along it
          const [O, Q] = faces.map((f) => [f.corner(g), ...f.steps(g, o), f.corner(o)]) as [Point[], Point[]]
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
