/**
 * The pure kernel of a tube's drawing (no three.js: it runs in a worker as the `shapes.tube` kind, `worker-kinds.ts`, and on the main thread the same): the arrays of
 * game-shapes-three's `tubeGeometry`, before its offset along the axis. A tube is a spun concrete pole, a pipe: a band round y with its wall and its bore.
 */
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
 * A crater in one face of the wall: where a round went in (a cone of crushed cover) or came out (`exit`: a wider scab). `face` 1 is the outer face, -1 the face of the
 * bore (a round through the far wall of the bore goes in by the bore's face and out by the outer one); `radius` and `depth` in metres, `seed` its own ragged edge and
 * rough floor. `caliber` is the round's diameter and `penetration` how deep it went into the wall there (metres, as the world has it): the tunnel it crushed in the
 * middle of its crater, as wide as the round and as deep as it went (none without them: a charge's scab). Two that overlap are one crater; an entry and an exit that
 * meet through the wall open it.
 */
export interface TubeCrater {
  readonly angle: number
  readonly y: number
  readonly radius: number
  readonly depth: number
  readonly face: 1 | -1
  readonly seed: number
  readonly exit?: boolean
  readonly caliber?: number
  readonly penetration?: number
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

/**
 * The arrays of a tube's drawing (`tubeArrays`), centred on the tube's middle (its `offset` not applied yet): positions, normals and uvs by vertex, and the index as
 * three.js picks it for a list of numbers (16 bits while every index is under 65535, else 32), so a geometry made of them is the one made of the lists.
 */
export interface TubeArrays {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly uvs: Float32Array
  readonly index: Uint16Array | Uint32Array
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
 * so two closer than that cross and are one; a flake smaller than a stone's face (π·`STONE`²) or narrower than a stone's radius on
 * average (twice its area over its outline) is the stone itself, torn out rough whole (so no sliver is left where the face is barely sunk, nor where the steep
 * cones by the hole crowd the flakes together). A flake comes off once the face is sunk `FLAKE_LEAST` into it, give or take as much with the aggregate; one
 * under the floor the round crushed is rough as the face is sunk.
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

/** How far past the tube a gap at its very end is read: nothing stands there, so the gap goes on (metres, further than any blur of it). */
const PAST_END = 1e3

/** A gap and the span up the tube it is read over (`low`, `top`): its own, and on past the tube's end when it reaches it. */
interface OpenHole extends TubeHole {
  readonly low: number
  readonly top: number
}

/**
 * The gaps of a tube `h` tall as they are read. No wall stands past the end, so a gap there has no edge to round or tear: reading one left a rim of wall, and the
 * ring of the end drawn in the air, over a gap all round.
 */
const openHoles = (holes: readonly TubeHole[], h: number): readonly OpenHole[] =>
  holes.map((hole) => ({ ...hole, low: hole.y0 <= -h / 2 + 1e-6 ? -PAST_END : hole.y0, top: hole.y1 >= h / 2 - 1e-6 ? PAST_END : hole.y1 }))

/** Whether the wall `d` metres round the point (`a` its angle, `y` its height, `r` the radius of the middle of the wall), along it and up it, is all in the holes. */
const inBlocks = (holes: readonly OpenHole[], a: number, y: number, r: number, d: number): boolean =>
  [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]].every(([ds, dy]) =>
    holes.some((hole) => Math.abs(turnBetween(a + ds! / r, hole.angle)) * r <= hole.width / 2 + 1e-9 && y + dy! >= hole.low - 1e-9 && y + dy! <= hole.top + 1e-9))

/** The shortest turn from `b` to `a` (radians, in [-π, π]). */
const turnBetween = (a: number, b: number): number => {
  const d = (a - b) % (Math.PI * 2)
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d
}

/** The radius of a crater's edge at the bearing `phi` from its middle: ragged, by its seed. */
const craterEdge = (c: TubeCrater, phi: number): number =>
  c.radius * (1 + 0.16 * Math.sin(3 * phi + c.seed * 6.28) + 0.1 * Math.sin(5 * phi + c.seed * 17.1) + 0.07 * Math.sin(8 * phi + c.seed * 31.4))


/** What every part of a tube's drawing reads of it: its height, wall and sides, its gaps, and its radii and angles. */
interface TubeFrame {
  readonly h: number
  readonly wall: number
  readonly n: number
  readonly holes: readonly TubeHole[]
  readonly craters: readonly TubeCrater[]
  readonly outerAt: (y: number) => number
  readonly innerAt: (y: number) => number
  readonly angle: (k: number) => number
}

const frameOf = (tube: TubeShape, gaps?: TubeGaps): TubeFrame => {
  const { radiusTop: rt, radiusBottom: rb, height: h, wall } = tube
  const n = Math.max(3, Math.floor(tube.segments))
  const outerAt = (y: number): number => rb + ((rt - rb) * (y + h / 2)) / h
  const innerAt = (y: number): number => Math.max(0, outerAt(y) - wall)
  const angle = (k: number): number => (k / n) * Math.PI * 2
  return { h, wall, n, holes: gaps?.holes ?? [], craters: gaps?.craters ?? [], outerAt, innerAt, angle }
}

/** The lists a drawing is laid into, and how a vertex is added to them (its number back). */
interface TubeOut {
  readonly positions: number[]
  readonly normals: number[]
  readonly uvs: number[]
  readonly index: number[]
  readonly vertex: (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) => number
}

const tubeOut = (): TubeOut => {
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
  return { positions, normals, uvs, index, vertex }
}

/** The arrays of what was laid into `out`, the index as three.js picks it for a list of numbers. */
const arraysOf = (out: TubeOut): TubeArrays => {
  const big = out.index.some((i) => i >= 65535)
  return { positions: new Float32Array(out.positions), normals: new Float32Array(out.normals), uvs: new Float32Array(out.uvs), index: big ? new Uint32Array(out.index) : new Uint16Array(out.index) }
}

/** A band of the tube between two heights, all round, outward (`out` 1, the outer face) or into the bore (-1): its normal leans by the taper. */
const side = (f: TubeFrame, o: TubeOut, out: 1 | -1, y0: number, y1: number): void => {
  const { h, n, angle } = f
  const radius = out === 1 ? f.outerAt : f.innerAt
  const slope = (radius(-h / 2) - radius(h / 2)) / h
  const len = Math.hypot(1, slope)
  const first = o.positions.length / 3
  for (let k = 0; k <= n; k++) {
    const s = Math.sin(angle(k)), c = Math.cos(angle(k))
    const nx = (out * s) / len, ny = (out * slope) / len, nz = (out * c) / len
    o.vertex(radius(y1) * s, y1, radius(y1) * c, nx, ny, nz, k / n, (y1 + h / 2) / h)
    o.vertex(radius(y0) * s, y0, radius(y0) * c, nx, ny, nz, k / n, (y0 + h / 2) / h)
  }
  for (let k = 0; k < n; k++) {
    const a = first + 2 * k, b = a + 1, c = a + 2, d = a + 3
    if (out === 1) o.index.push(a, b, c, b, d, c)
    else o.index.push(a, c, b, b, c, d)
  }
}

/** An end of the tube at height `y`, facing up (`up` 1) or down: a ring of its wall with the bore open. */
const ring = (f: TubeFrame, o: TubeOut, y: number, up: 1 | -1): void => {
  const { n, angle } = f
  const first = o.positions.length / 3
  const outer = f.outerAt(y), inner = f.innerAt(y)
  for (let k = 0; k <= n; k++) {
    const s = Math.sin(angle(k)), c = Math.cos(angle(k))
    o.vertex(outer * s, y, outer * c, 0, up, 0, 0.5 + 0.5 * s, 0.5 + 0.5 * c)
    o.vertex(inner * s, y, inner * c, 0, up, 0, 0.5 + (0.5 * s * inner) / outer, 0.5 + (0.5 * c * inner) / outer)
  }
  for (let k = 0; k < n; k++) {
    const a = first + 2 * k, b = a + 1, c = a + 2, d = a + 3
    if (up === 1) o.index.push(a, c, b, b, c, d)
    else o.index.push(a, b, c, b, d, c)
  }
}

/** The stretch the breaks reach (`[lo, hi]`, empty when `hi` is not past `lo`), padded so its seam with the plain wall lies where nothing is broken. */
const stretchOf = (f: TubeFrame): readonly [number, number] => {
  let lo = Infinity, hi = -Infinity
  for (const hole of f.holes) {
    // (the scab round a hole reaches half its blur past the hole's middle, moved by the edge's noise)
    const pad = (SPALL_KERNEL / 2) * Math.max(hole.width, hole.y1 - hole.y0) + HOLE_WARP
    lo = Math.min(lo, hole.y0 - pad)
    hi = Math.max(hi, hole.y1 + pad)
  }
  for (const c of f.craters) {
    lo = Math.min(lo, c.y - FINE_PAD * c.radius)
    hi = Math.max(hi, c.y + FINE_PAD * c.radius)
  }
  return [Math.max(-f.h / 2, lo), Math.min(f.h / 2, hi)]
}

/** How far each face is sunk at a point of the broken wall, and whether the wall is open there (`StretchGrid.sunk`). */
interface Sunk {
  readonly out: number
  readonly inn: number
  readonly open: boolean
  readonly phi: number
  readonly frac: number
  readonly s: number
  readonly y: number
  readonly floorOut: number
  readonly floorIn: number
}

/** A face of the broken stretch as its flakes break it off: outward (1) or into the bore, its seed, and the depths its flakes break off at, from the face down. */
interface FaceCuts {
  readonly out: 1 | -1
  readonly seed: number
  readonly cuts: readonly number[]
}

/**
 * The piece of a triangle (its points `C` in the order it is laid) at the level `lv` of a face's field `F`: its points there and where the field passes its levels along
 * its edges (`g` to `o`, `cut` the level; a point of the grid has `g` = `o`), each with the edges of the triangle it lies on.
 */
interface Spot {
  readonly g: number
  readonly o: number
  readonly cut: number
  readonly edges: readonly number[]
}

const pieceOf = (C: readonly number[], F: (g: number) => number, lv: number): Spot[] => {
  const poly: Spot[] = []
  for (let e = 0; e < 3; e++) {
    const A = C[e]!, B = C[(e + 1) % 3]!
    if (Math.floor(F(A)) === lv) poly.push({ g: A, o: A, cut: 0, edges: [(e + 2) % 3, e] })
    const lines = [lv, lv + 1].filter((cut) => (F(A) - cut) * (F(B) - cut) < 0)
    if (F(B) < F(A)) lines.reverse()
    for (const cut of lines) poly.push({ g: Math.min(A, B), o: Math.max(A, B), cut, edges: [e] })
  }
  return poly
}

/**
 * The grid of the broken stretch of the wall, `y0` to `y1`, and what each of its points is, each read alone: its fine rows (`rowY`) and columns all round (`total`, the
 * last side's last column the first side's first), how each face is sunk at a point (`sunk`, `cellAt`), each face's flakes (`faces`, `fieldOf`, `roughOf`) and the size
 * of the piece of a flake in one triangle (`pieceSize`). What joins the points into flakes is the `Stretch`'s.
 */
interface StretchGrid {
  readonly f: TubeFrame
  readonly y0: number
  readonly y1: number
  readonly rows: number
  readonly cols: number
  readonly total: number
  readonly levels: number
  /** Whether a round went through each hole (a crater of each face in it): what the wall round the hole is, by it. */
  readonly shot: readonly boolean[]
  readonly gi: (i: number, J: number) => number
  readonly rowY: (i: number) => number
  readonly sunk: (a: number, y: number) => Sunk
  readonly cellAt: (g: number) => Sunk
  readonly baseOf: (g: number) => readonly [number, number, number]
  readonly triOf: (id: number) => readonly [number, number, number]
  readonly faces: readonly [FaceCuts, FaceCuts]
  readonly fieldOf: (fi: 0 | 1, c: Sunk) => number
  readonly roughOf: (c: Sunk) => readonly [number, number]
  readonly pieceSize: (fi: 0 | 1, t: readonly number[], id: number, lv: number, F: (g: number) => number, whole: (id: number) => boolean, edgeTris: (g: number, o: number) => readonly number[]) => readonly [number, number]
}

const stretchGrid = (f: TubeFrame, y0: number, y1: number): StretchGrid => {
  const { wall, angle, outerAt, innerAt, craters } = f
  const holes = openHoles(f.holes, f.h)
  const rows = Math.max(1, Math.ceil((y1 - y0) / FINE_ROW))
  const cols = SUB_COLUMNS
  const total = f.n * cols
  // the blocks a round went through: its entry crater and its exit's scab lie in them, one in each face (a block a charge blew out has the scab of its outer face
  // only, and opens as a blind breach)
  const shot = holes.map((hole) => {
    const faces = craters.filter((c) => Math.abs(turnBetween(c.angle, hole.angle)) * (outerAt(c.y) - wall / 2) <= hole.width / 2 && c.y >= hole.y0 && c.y <= hole.y1).map((c) => c.face)
    return faces.includes(1) && faces.includes(-1)
  })
  const blind = holes.filter((_, i) => !shot[i])
  // the craters that may reach a height: past 1.35 of its radius up or down none does (`sunk` passes it), so a row asks only its own, not every round of a
  // burst; the rows ask in turn, so the last height's are kept
  let craterY = NaN
  let craterList: readonly TubeCrater[] = craters
  const cratersAt = (y: number): readonly TubeCrater[] => {
    if (y !== craterY) {
      craterY = y
      craterList = craters.filter((c) => Math.abs(y - c.y) < c.radius * 1.35)
    }
    return craterList
  }
  // how far each face is sunk at a point of the wall (`a` its angle, `y` its height), and whether the wall is open there
  const sunk = (a: number, y: number): Sunk => {
    const r = outerAt(y) - wall / 2
    const s = a * r
    const noise = grain(s, y, 1)
    // the scab round the breach is looked up from the point moved by a coarse noise (`HOLE_WARP` over `HOLE_WARP_SCALE`), so its reach wanders with the aggregate
    const ws = s + HOLE_WARP * grain(s / HOLE_WARP_SCALE, y / HOLE_WARP_SCALE, 7)
    const wy = y + HOLE_WARP * grain(s / HOLE_WARP_SCALE, y / HOLE_WARP_SCALE, 13)
    const blocks = (list: readonly OpenHole[], ps: number, py: number, kernel: number): number => {
      let sum = 0
      for (const hole of list) {
        const high = hole.y1 - hole.y0
        const across = overlap(turnBetween(ps / r, hole.angle) * r, hole.width, kernel * hole.width)
        if (across > 0) sum += across * overlap(py - (hole.low + hole.top) / 2, hole.top - hole.low, kernel * high)
      }
      return sum
    }
    // the blocks the world took out round the point: those a round went through (a crater in them) and those that went with no round (a charge, a cut)
    const inHole = (hole: OpenHole): boolean => Math.abs(turnBetween(a, hole.angle)) * r <= hole.width / 2 && y >= hole.low && y <= hole.top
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
    for (const c of cratersAt(y)) {
      const rf = c.face === 1 ? outerAt(y) : innerAt(y)
      const ds = turnBetween(a, c.angle) * rf, dy = y - c.y
      const rho = Math.hypot(ds, dy)
      if (rho >= c.radius * 1.35) continue
      const reach = craterEdge(c, Math.atan2(dy, ds))
      if (rho >= reach) continue
      const t = rho / reach
      // a crater's floor is rough with the aggregate. In its middle lies the tunnel the round crushed (modified NDRC, Kennedy 1976; Li et al. 2005, IJIE 31: a
      // crater cone, then a tunnel as wide as the round down to the depth it went, `penetration`): as wide as its caliber, as deep as the crater or the round
      // went, whichever is deeper. The entry's cone rises steep from the tunnel and flattens to a grazing lip at the rim, where its fracture leaves the face:
      // wide shallow flakes at the rim, steep broken concrete by the hole. The exit's scab is the hole the shear plug left (the same sources: a truncated cone
      // from the tunnel to the scab's rim on the back face, its side straight): as deep as the scab at the tunnel, shallower evenly to nothing at the rim
      const tunnel = (c.caliber ?? 0) / 2 / reach
      const rough = 1 + 0.2 * t * grain(s, y, c.seed * 97)
      const fall = Math.min(1, (1 - t) / (1 - Math.min(tunnel, 0.99)))
      const bowl = c.exit ? fall : fall ** 2
      const deepest = Math.min(wall, c.exit ? c.depth : Math.max(c.depth, c.penetration ?? 0))
      const depth = t <= tunnel ? deepest : Math.min(wall, c.depth, c.depth * bowl * rough)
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
        floorOut = Math.max(floorOut === Infinity ? 0 : floorOut, deepest)
      } else {
        inn = Math.max(inn, depth)
        keepIn *= 1 - cone / wall
        floorIn = Math.max(floorIn === Infinity ? 0 : floorIn, deepest)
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
    return { out, inn, open, phi, frac: out / Math.max(1e-9, out + inn), s, y, floorOut, floorIn }
  }
  const gi = (i: number, J: number): number => i * total + (((J % total) + total) % total)
  const rowY = (i: number): number => y0 + ((y1 - y0) * i) / rows
  // a point of the stretch (`g`: row `i`, column `J` all round) on the sides' flat faces, `x`, `z` a share of the radius
  const flatPoint = (g: number): readonly [number, number, number] => {
    const i = Math.floor(g / total), J = g % total
    const k = Math.floor(J / cols), t = (J % cols) / cols
    return [Math.sin(angle(k)) + (Math.sin(angle(k + 1)) - Math.sin(angle(k))) * t, rowY(i), Math.cos(angle(k)) + (Math.cos(angle(k + 1)) - Math.cos(angle(k))) * t]
  }
  const cellAt = (g: number): Sunk => {
    const [x, y, z] = flatPoint(g)
    return sunk(Math.atan2(x, z), y)
  }
  // the triangles of the stretch all round, as each side lays them (top-left, bottom-left, top-right; bottom-left, bottom-right, top-right)
  const triOf = (id: number): readonly [number, number, number] => {
    const cell = id >> 1
    const i = Math.floor(cell / total), J = cell % total
    return id & 1 ? [gi(i, J), gi(i, J + 1), gi(i + 1, J + 1)] : [gi(i + 1, J), gi(i, J), gi(i + 1, J + 1)]
  }
  /**
   * Each face broken off in flakes. A flake is as thick as the concrete it tears round: from the mortar between the stones (`FLAKE_THIN`, the finest coarse
   * grain) to a whole stone (`AGGREGATE`), each flake its own (`cuts`: the depths they break off at, from the face down), so the steps are of every height, not a
   * staircase, thinnest at the rim. A flake comes off where the face is sunk `FLAKE_LEAST` into it, give or take as much with the aggregate (the fracture
   * between two passes either side of a stone). Each flake is one piece or none: where it would be smaller than a stone's face or narrower than a stone's radius
   * (`FLAKE_WIDE`; near the hole, where the cones are steep and the flakes crowd into slivers), where it would lie under the floor the round crushed, or where
   * the two faces' would meet through the wall, the whole of it is drawn rough as the face is sunk, the stones standing out of it or pulled out by a quarter
   * of their radius. So the line between a flat and the rough face is always the flake's own outline, never a sliver between two lines.
   */
  const facesOf = (out: 1 | -1, seed: number): FaceCuts => {
    // (the scab's fracture leaves the face at a grazing angle and turns into the wall towards the hole: its flakes are thinnest at the rim, thicker inward)
    const thicknesses: number[] = []
    for (let k = 1, sum = 0; sum < wall; k++) {
      thicknesses.push(FLAKE_THIN + (AGGREGATE - FLAKE_THIN) * hash1(seed * 131.7 + k * 17.3))
      sum += thicknesses[k - 1]!
    }
    const cuts = [0]
    for (const t of thicknesses.sort((p, q) => p - q)) cuts.push(cuts[cuts.length - 1]! + t)
    return { out, seed, cuts }
  }
  const faces = [facesOf(1, 41), facesOf(-1, 43)] as const
  // how many flakes down a face is sunk at a point (continuous: `k` and the share of the next one), and where its flakes' levels pass
  const fieldOf = (fi: 0 | 1, c: Sunk): number => {
    const { out, seed, cuts } = faces[fi]
    const d = out === 1 ? c.out : c.inn
    let k = 0
    while (k + 2 < cuts.length && cuts[k + 1]! <= d) k++
    const down = k + Math.min(1.5, (d - cuts[k]!) / (cuts[k + 1]! - cuts[k]!))
    const f = down + 1 - FLAKE_LEAST + FLAKE_LEAST * grain(c.s, c.y, seed)
    // (never on a whole level at a point of the drawing: each flake's outline crosses between them)
    return Math.abs(f - Math.round(f)) < 1e-7 ? Math.round(f) + (f >= Math.round(f) ? 1e-7 : -1e-7) : f
  }
  // the face where no flake is drawn, as it is sunk: rough with the stones standing out of it or pulled out of it by up to a quarter of their radius, never
  // under the floor the round crushed: a stone that would be pulled out under it stands out of it as much
  const roughOne = (fi: 0 | 1, c: Sunk): number => {
    const { out, seed } = faces[fi]
    const floor = out === 1 ? c.floorOut : c.floorIn
    const d = (out === 1 ? c.out : c.inn) + (STONE / 4) * grain(c.s, c.y, seed + 2)
    return Math.max(0, d > floor ? 2 * floor - d : d)
  }
  const roughOf = (c: Sunk): readonly [number, number] => {
    let rout = roughOne(0, c)
    let rin = roughOne(1, c)
    // (the stones pulled out of the two rough faces never meet through the wall the world kept)
    const both = rout + rin
    if (!c.open && both > wall * 0.96) {
      rout = (rout * wall * 0.96) / both
      rin = (rin * wall * 0.96) / both
    }
    return [rout, rin]
  }
  // the size of the piece of a flake (`lv` of face `fi`) in one triangle, on its flat: its area, and the length of its outline where no whole triangle lies across
  const pieceSize = (fi: 0 | 1, t: readonly number[], id: number, lv: number, F: (g: number) => number, whole: (id: number) => boolean, edgeTris: (g: number, o: number) => readonly number[]): readonly [number, number] => {
    const fl = faces[fi]
    const poly = pieceOf(t, F, lv)
    const ps = poly.map((S) => {
      const w = S.g === S.o ? 0 : (S.cut - F(S.g)) / (F(S.o) - F(S.g))
      const A = flatPoint(S.g), B = flatPoint(S.o)
      const y = A[1] + (B[1] - A[1]) * w
      const r = fl.out === 1 ? outerAt(y) - fl.cuts[lv]! : innerAt(y) + fl.cuts[lv]!
      return [(A[0] + (B[0] - A[0]) * w) * r, y, (A[2] + (B[2] - A[2]) * w) * r] as const
    })
    let a = 0
    for (let w = 1; w + 1 < ps.length; w++) {
      const P = ps[0]!, Q = ps[w]!, R = ps[w + 1]!
      const e1 = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], e2 = [R[0] - P[0], R[1] - P[1], R[2] - P[2]]
      a += Math.hypot(e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!) / 2
    }
    // (its outline: the lines where the field passes its levels, and the edges of the triangle with no piece of it across them)
    let p = 0
    for (let w = 0; w < poly.length; w++) {
      const S = poly[w]!, T = poly[(w + 1) % poly.length]!
      const e = S.edges.find((x) => T.edges.includes(x))
      if (e !== undefined) {
        const other = edgeTris(t[e]!, t[(e + 1) % 3]!).find((x) => x !== id)
        if (other !== undefined && whole(other)) continue
      }
      const P = ps[w]!, Q = ps[(w + 1) % ps.length]!
      p += Math.hypot(Q[0] - P[0], Q[1] - P[1], Q[2] - P[2])
    }
    return [a, p]
  }
  // a piece is keyed by its triangle and its level, one key a level of either face: a face's field never passes its cuts (`fieldOf`), so a wall of any thickness has a
  // key for every flake (64 fixed levels ran out past ~0.29 m of wall, 4.75 mm flakes, and joined flakes of two triangles)
  const levels = Math.max(...faces.map((fl) => fl.cuts.length)) + 1
  return { f, y0, y1, rows, cols, total, levels, shot, gi, rowY, sunk, cellAt, baseOf: flatPoint, triOf, faces, fieldOf, roughOf, pieceSize }
}

/**
 * What the drawing of a side of the broken stretch reads of the stretch as a whole: how each point of it is sunk (`cell`, `field`, `rough`), which triangles the wall
 * stays in (`whole`), the triangles round an edge or a point, in their order, and whether a flake of a face is drawn as a flat in a triangle (`flatAt`).
 */
interface Stretch {
  readonly cell: (g: number) => Sunk
  readonly field: (fi: 0 | 1, g: number) => number
  readonly rough: (fi: 0 | 1, g: number) => number
  readonly whole: (id: number) => boolean
  readonly edgeTris: (g: number, o: number) => readonly number[]
  readonly pointTris: (g: number) => readonly number[]
  readonly flatAt: (fi: 0 | 1, id: number, lv: number) => boolean
}

/** The whole stretch read at once: every point, every flake joined across the triangles (`tubeArrays` draws every side of it). */
const wholeStretch = (grid: StretchGrid): Stretch => {
  const { rows, total, gi, levels: LEVELS, faces, f } = grid
  const { wall } = f
  // every point of the stretch, all round (`total` columns, the last side's last column the first side's first): a flake or the breach runs across the sides
  const cells: Sunk[] = []
  for (let i = 0; i <= rows; i++) {
    for (let J = 0; J < total; J++) cells.push(grid.cellAt(gi(i, J)))
  }
  const fields = [cells.map((c) => grid.fieldOf(0, c)), cells.map((c) => grid.fieldOf(1, c))] as const
  const roughs = cells.map((c) => grid.roughOf(c))
  const rough = [roughs.map((r) => r[0]), roughs.map((r) => r[1])] as const
  // the triangles of the stretch all round, the edges they share and the points they meet at; a triangle with a point where the wall is open is no flake's
  const N = cells.length
  const tris: Array<readonly [number, number, number]> = []
  for (let id = 0; id < rows * total * 2; id++) tris.push(grid.triOf(id))
  const whole = tris.map((t) => t.every((g) => !cells[g]!.open))
  const edgeKey = (g: number, o: number): number => Math.min(g, o) * N + Math.max(g, o)
  const byEdge = new Map<number, number[]>()
  const byPoint: number[][] = cells.map(() => [])
  tris.forEach((t, id) => {
    for (let e = 0; e < 3; e++) {
      const key = edgeKey(t[e]!, t[(e + 1) % 3]!)
      const list = byEdge.get(key)
      if (list) list.push(id)
      else byEdge.set(key, [id])
    }
    for (const g of t) byPoint[g]!.push(id)
  })
  const isWhole = (id: number): boolean => whole[id]!
  const edgeTris = (g: number, o: number): readonly number[] => byEdge.get(edgeKey(g, o))!
  // each flake of a face: the pieces of its level joined across the edges of the triangles and round their points, and whether it is drawn as a flat
  const flakeOf = faces.map((_, fi) => {
    // (a flat array over every key, not a map: a stretch broken all over has some fifty thousand triangles, and the map was most of a build)
    const parent = new Int32Array(tris.length * LEVELS).fill(-1)
    const find = (x: number): number => {
      let r = x
      while (parent[r]! !== r) r = parent[r]!
      while (parent[x]! !== r) {
        const next = parent[x]!
        parent[x] = r
        x = next
      }
      return r
    }
    const join = (x: number, y: number): void => {
      const a = find(x), b = find(y)
      if (a !== b) parent[a] = b
    }
    const field = fields[fi as 0 | 1]
    const F = (g: number): number => field[g]!
    for (let id = 0; id < tris.length; id++) {
      if (!whole[id]) continue
      const t = tris[id]!
      const f0 = F(t[0]), f1 = F(t[1]), f2 = F(t[2])
      const top = Math.floor(Math.max(f0, f1, f2))
      for (let lv = Math.floor(Math.min(f0, f1, f2)); lv <= top; lv++) parent[id * LEVELS + lv] = id * LEVELS + lv
    }
    for (const [key, list] of byEdge) {
      if (list.length < 2 || !whole[list[0]!] || !whole[list[1]!]) continue
      const g = Math.floor(key / N), o = key % N
      for (let lv = Math.floor(Math.min(F(g), F(o))); lv <= Math.floor(Math.max(F(g), F(o))); lv++) join(list[0]! * LEVELS + lv, list[1]! * LEVELS + lv)
    }
    byPoint.forEach((list, g) => {
      const round = list.filter((id) => whole[id])
      for (const id of round.slice(1)) join(round[0]! * LEVELS + Math.floor(F(g)), id * LEVELS + Math.floor(F(g)))
    })
    return { find, F }
  })
  // the size of each flake drawn as a flat (its area and the length of its outline, on its flat), and whether it lies anywhere under the floor a round crushed
  const flat = faces.map((fl, fi) => {
    const { find, F } = flakeOf[fi]!
    // (by the flake's key, flat arrays: maps of these were a third of a build)
    const keys = tris.length * LEVELS
    const area = new Float64Array(keys)
    const edge = new Float64Array(keys)
    const levelOf = new Int32Array(keys)
    const seen = new Uint8Array(keys)
    const deep = new Uint8Array(keys)
    tris.forEach((t, id) => {
      if (!whole[id]) return
      const f0 = F(t[0]), f1 = F(t[1]), f2 = F(t[2])
      const top = Math.floor(Math.max(f0, f1, f2))
      for (let lv = Math.floor(Math.min(f0, f1, f2)); lv <= top; lv++) {
        const root = find(id * LEVELS + lv)
        levelOf[root] = lv
        seen[root] = 1
        if (t.some((g) => fl.cuts[lv]! > (fl.out === 1 ? cells[g]!.floorOut : cells[g]!.floorIn))) deep[root] = 1
        const [a, p] = grid.pieceSize(fi as 0 | 1, t, id, lv, F, isWhole, edgeTris)
        area[root] += a
        edge[root] += p
      }
    })
    // (the face itself, sunk nothing, is never rough; a flake is a flat when it is a stone's face across and a stone's radius wide, `2·area/outline`, with a
    // hair to spare for the round of the wall)
    const flat = new Uint8Array(keys)
    for (let root = 0; root < keys; root++) {
      if (!seen[root]) continue
      const a = area[root]!
      flat[root] = levelOf[root] === 0 || (a >= 1.02 * Math.PI * STONE ** 2 && (2 * a) / edge[root]! >= 1.02 * FLAKE_WIDE && !deep[root]) ? 1 : 0
    }
    return flat
  })
  const flatAt = (fi: 0 | 1, id: number, lv: number): boolean => lv === 0 || flat[fi]![flakeOf[fi]!.find(id * LEVELS + lv)] === 1
  // the two faces' flats never meet through the wall where the world kept it: where a flat would come closer to the other face than a twenty-fifth of the
  // wall, its flake is drawn rough (a flat only ever leaves, so one pass sees them all)
  tris.forEach((t, id) => {
    if (!whole[id]) return
    const levels = faces.map((_, fi) => {
      const ft = t.map((g) => fields[fi as 0 | 1][g]!)
      return [Math.floor(Math.min(...ft)), Math.floor(Math.max(...ft))] as const
    })
    const deepest = faces.map((fl, fi) => {
      let d = Math.max(...t.map((g) => rough[fi as 0 | 1][g]!))
      for (let lv = levels[fi]![0]; lv <= levels[fi]![1]; lv++) if (flatAt(fi as 0 | 1, id, lv)) d = Math.max(d, fl.cuts[lv]!)
      return d
    })
    faces.forEach((fl, fi) => {
      for (let lv = Math.max(1, levels[fi]![0]); lv <= levels[fi]![1]; lv++) {
        if (flatAt(fi as 0 | 1, id, lv) && fl.cuts[lv]! + deepest[1 - fi]! >= wall * 0.96) (flat[fi]![flakeOf[fi]!.find(id * LEVELS + lv)] = 0)
      }
    })
  })
  return {
    cell: (g) => cells[g]!,
    field: (fi, g) => fields[fi][g]!,
    rough: (fi, g) => rough[fi][g]!,
    whole: isWhole,
    edgeTris,
    pointTris: (g) => byPoint[g]!,
    flatAt,
  }
}

/** A flake as `askedStretch` keeps it: followed, and whole (`VALID`); cut by the gaps asked since, what is left of it not followed again yet (`CUT`); or given up (`DROPPED`). */
const VALID = 0
const CUT = 1
const DROPPED = 2

/**
 * A flake of a face at a level, as `askedStretch` follows it: the triangles of it in their order, with the size of its piece in each (`area`, `edge`) and what each says
 * of it (`marks`: `DEEP` under the floor a round crushed, `KILLER` where the other face may come close enough to stop it being a flat), whether its size makes it a flat,
 * the triangles the pass over it asks (`killers`, in their order) and how far that pass has come in the round asked (`epoch`). A flake cut by the gaps asked since it was
 * followed (`state` `CUT`) keeps the triangles of it they cut (`cut`, their keys dropped), and once what is left of it is looked at (`settled`), the small pieces of it
 * the cut split off (`apart`, their keys dropped too) and the triangles cut beside the rest (`front`): the rest is taken whole into the flake that reaches it
 * (`forward`), not followed again.
 */
interface Flake extends FlakeRows {
  readonly killers: Int32Array
  readonly flat: boolean
  scan: number
  killedAt: number
  epoch: number
  state: number
  cut: Set<number> | null
  settled: boolean
  front: number[] | null
  apart: Set<number> | null
  forward: Flake | null
  taken: number
}

const DEEP = 1
const KILLER = 2

/**
 * What `askedStretch` has read of a stretch, by point and triangle of its grid: each point (`cells`, `fields` and `roughs`, NaN not read yet), whether the wall stays in
 * each triangle (`whole`: 0 not read, 1 no, 2 yes), the size of each piece of a flake (`pieces`, by triangle and level) and the flakes by triangle and level. A
 * `TubeNearReader` keeps it from one read to the next and passes it on to the reader of the next gaps asked of the same tube where they did not change (`epoch`: the
 * gaps asked so far; `floods`: the flakes followed; `flooded`: the triangles its flakes were followed through, `sized`: the pieces it sized).
 */
interface AskedCache {
  readonly cells: Array<Sunk | undefined>
  readonly fields: readonly [Float64Array, Float64Array]
  readonly roughs: readonly [Float64Array, Float64Array]
  readonly whole: Uint8Array
  readonly pieces: readonly [Map<number, readonly [number, number]>, Map<number, readonly [number, number]>]
  readonly flakes: readonly [Map<number, Flake>, Map<number, Flake>]
  epoch: number
  floods: number
  flooded: number
  sized: number
}

const askedCache = (grid: StretchGrid): AskedCache => {
  const points = (grid.rows + 1) * grid.total
  const unread = (): Float64Array => new Float64Array(points).fill(NaN)
  return {
    cells: new Array<Sunk | undefined>(points),
    fields: [unread(), unread()],
    roughs: [unread(), unread()],
    whole: new Uint8Array(grid.rows * grid.total * 2),
    pieces: [new Map(), new Map()],
    flakes: [new Map(), new Map()],
    epoch: 0,
    floods: 0,
    flooded: 0,
    sized: 0,
  }
}

/** The flake a key is in now (`forward`: a cut flake taken into another), or none where its flake was given up. */
const flakeAt = (map: Map<number, Flake>, key: number): Flake | undefined => {
  const known = map.get(key)
  if (!known) return undefined
  let fl = known
  while (fl.forward) fl = fl.forward
  if (fl !== known) map.set(key, fl)
  return fl.state === DROPPED ? undefined : fl
}

/** A flake's triangles in their order, with the size of its piece in each and what each says of it (`Flake`). */
interface FlakeRows {
  readonly ids: Int32Array
  readonly area: Float64Array
  readonly edge: Float64Array
  readonly marks: Uint8Array
}

/** The six triangles round a point of a stretch's grid (`askedStretch`'s `pointTris`): the row and column of each one's cell off the point's, and its half. */
const ROUND_DI = [-1, 0, -1, 0, 0, -1] as const
const ROUND_DJ = [0, 0, -1, 0, -1, -1] as const
const ROUND_HALF = [0, 0, 0, 1, 1, 1] as const

/** Two lists of a flake's triangles in their order, with what each keeps of them, as one in their order. */
const mergeParts = (p: FlakeRows, q: FlakeRows): FlakeRows => {
  const n = p.ids.length + q.ids.length
  const out = { ids: new Int32Array(n), area: new Float64Array(n), edge: new Float64Array(n), marks: new Uint8Array(n) }
  for (let a = 0, b = 0, k = 0; k < n; k++) {
    const src = b >= q.ids.length || (a < p.ids.length && p.ids[a]! < q.ids[b]!) ? p : q
    const w = src === p ? a++ : b++
    out.ids[k] = src.ids[w]!
    out.area[k] = src.area[w]!
    out.edge[k] = src.edge[w]!
    out.marks[k] = src.marks[w]!
  }
  return out
}

/**
 * The stretch read only where it is asked (`tubeArraysNear`): a point when a triangle reads it, a flake when a triangle drawn reads it, from the triangles its level joins
 * (across their edges and round their points, as `wholeStretch` joins them), its size summed triangle by triangle in their order. Whether a flake that is a flat stays
 * one is what the pass over every triangle in their order (`wholeStretch`) left it: it is followed back only through the triangles that flake lies in, each asking the
 * other face's flakes there as they were before it. Every number is the one `wholeStretch` reads. What it reads is kept in `kept`.
 */
const askedStretch = (grid: StretchGrid, kept: AskedCache = askedCache(grid)): Stretch => {
  const { rows, total, levels: LEVELS, faces, f } = grid
  const { cells, fields, roughs, pieces, flakes } = kept
  const cell = (g: number): Sunk => {
    let c = cells[g]
    if (!c) {
      c = grid.cellAt(g)
      cells[g] = c
    }
    return c
  }
  const field = (fi: 0 | 1, g: number): number => {
    let v = fields[fi][g]!
    if (Number.isNaN(v)) {
      v = grid.fieldOf(fi, cell(g))
      fields[fi][g] = v
    }
    return v
  }
  const rough = (fi: 0 | 1, g: number): number => {
    let r = roughs[fi][g]!
    if (Number.isNaN(r)) {
      const both = grid.roughOf(cell(g))
      roughs[0][g] = both[0]
      roughs[1][g] = both[1]
      r = both[fi]
    }
    return r
  }
  const whole = (id: number): boolean => {
    let w = kept.whole[id]!
    if (w === 0) {
      w = grid.triOf(id).every((g) => !cell(g).open) ? 2 : 1
      kept.whole[id] = w
    }
    return w === 2
  }
  // the triangles a point of the grid is in, in their order (two of each half round it, as `grid.triOf` lays them)
  const pointTris = (g: number): readonly number[] => {
    const i = Math.floor(g / total), J = g % total
    const ids: number[] = []
    for (const [di, dJ, half] of [[-1, 0, 0], [0, 0, 0], [-1, -1, 0], [0, 0, 1], [0, -1, 1], [-1, -1, 1]] as const) {
      const ri = i + di
      if (ri < 0 || ri >= rows) continue
      ids.push((ri * total + (((J + dJ) % total) + total) % total) * 2 + half)
    }
    return ids.sort((a, b) => a - b)
  }
  const edgeTris = (g: number, o: number): readonly number[] => pointTris(g).filter((id) => grid.triOf(id).includes(o))
  // the size of the piece of a flake in a triangle (`grid.pieceSize`), each read once
  const pieceSize = (fi: 0 | 1, t: readonly number[], id: number, lv: number, F: (g: number) => number): readonly [number, number] => {
    const key = id * LEVELS + lv
    let size = pieces[fi].get(key)
    if (!size) {
      size = grid.pieceSize(fi, t, id, lv, F, whole, edgeTris)
      pieces[fi].set(key, size)
      kept.sized++
    }
    return size
  }
  // the triangle across each edge of a triangle (`grid.triOf`'s order: its first, second and third edge), -1 past the ends of the stretch: the one `edgeTris` gives
  // besides it, read off the grid
  const across = (id: number, e: number): number => {
    const c = id >> 1
    const i = Math.floor(c / total), J = c % total
    const at = (ri: number, rJ: number, half: number): number => (ri < 0 || ri >= rows ? -1 : (ri * total + (((rJ % total) + total) % total)) * 2 + half)
    if (id & 1) return e === 0 ? at(i - 1, J, 0) : e === 1 ? at(i, J + 1, 0) : at(i, J, 0)
    return e === 0 ? at(i, J - 1, 1) : e === 1 ? at(i, J, 1) : at(i + 1, J, 1)
  }
  // the triangles a flake's level `lv` of face `fi` joins the triangle `id` to (across its edges and round its points), each handed to `visit` (`id` itself among them)
  const joined = (fi: 0 | 1, id: number, lv: number, visit: (other: number) => void): void => {
    const t = grid.triOf(id)
    for (let e = 0; e < 3; e++) {
      const other = across(id, e)
      if (other < 0 || !whole(id) || !whole(other)) continue
      const fg = field(fi, t[e]!), fo = field(fi, t[(e + 1) % 3]!)
      if (lv < Math.floor(Math.min(fg, fo)) || lv > Math.floor(Math.max(fg, fo))) continue
      visit(other)
    }
    // (the triangles round a point, two of each half round it as `pointTris` gives them, without a list made for each: a triangle may come more than once)
    for (const g of t) {
      if (Math.floor(field(fi, g)) !== lv) continue
      const i = Math.floor(g / total), J = g % total
      for (let k = 0; k < 6; k++) {
        const ri = i + ROUND_DI[k]!
        if (ri < 0 || ri >= rows) continue
        const other = (ri * total + (((J + ROUND_DJ[k]!) % total) + total) % total) * 2 + ROUND_HALF[k]!
        if (whole(other)) visit(other)
      }
    }
  }
  /**
   * What is left of a flake the gaps asked since cut: each piece of it lies beside a triangle cut (the flake was one piece), and a triangle it keeps joins the same
   * triangles it joined (the gaps changed none of them: `carried`), so the triangles it joins are its own, kept or cut. Its triangles beside the cut are followed
   * through those it keeps, a triangle a piece in turn, pieces that meet made one, until at most one piece is still growing: each piece that stopped is all of a piece
   * of what is left, followed whole, and is followed again with the flake that reaches it (`apart`, its keys dropped); the one still growing is the rest of the
   * flake, taken whole into the flake that reaches it with the triangles cut beside it (`front`). So it costs the pieces the cut split off, not the flake.
   */
  const settle = (fi: 0 | 1, fl: Flake, lv: number): void => {
    const map = flakes[fi]
    const cut = fl.cut!
    const own = (x: number): boolean => flakeAt(map, x * LEVELS + lv) === fl
    const beside: number[] = []
    for (const y of cut) {
      if (!whole(y)) continue
      joined(fi, y, lv, (x) => {
        if (own(x)) beside.push(x)
      })
    }
    // (each piece: its triangles, the next to follow, and the piece it was made one with)
    const pieceOf = new Map<number, number>()
    const ids: number[][] = []
    const next: number[] = []
    const into: number[] = []
    const root = (p: number): number => {
      while (into[p] !== p) p = into[p] = into[into[p]!]!
      return p
    }
    for (const x of beside) {
      if (pieceOf.has(x)) continue
      pieceOf.set(x, ids.length)
      into.push(ids.length)
      next.push(0)
      ids.push([x])
    }
    const growing = (): number[] => ids.map((_, p) => p).filter((p) => root(p) === p && next[p]! < ids[p]!.length)
    let live = growing()
    while (live.length > 1) {
      for (const p of live) {
        if (root(p) !== p || next[p]! >= ids[p]!.length) continue
        const id = ids[p]![next[p]!++]!
        kept.flooded++
        joined(fi, id, lv, (x) => {
          if (!own(x)) return
          const q = pieceOf.get(x)
          if (q === undefined) {
            // (to the piece it is part of now: it may have been made one with a larger since)
            const now = root(p)
            pieceOf.set(x, now)
            ids[now]!.push(x)
            return
          }
          const r = root(q), mine = root(p)
          if (r === mine) return
          // (two pieces meet: they are one, the larger's; the smaller's triangles still to follow are followed as the larger's)
          const [big, small] = ids[r]!.length >= ids[mine]!.length ? [r, mine] : [mine, r]
          ids[big]!.push(...ids[small]!.slice(next[small]!))
          next[small] = ids[small]!.length
          into[small] = big
        })
      }
      live = growing()
    }
    const rest = live.length === 1 ? live[0]! : -1
    // the triangles cut beside each piece, from its triangles beside the cut
    const frontOf = (piece: number): number[] => {
      const front = new Set<number>()
      for (const x of beside) {
        if (root(pieceOf.get(x)!) !== piece) continue
        joined(fi, x, lv, (y) => {
          if (cut.has(y)) front.add(y)
        })
      }
      return [...front]
    }
    // each piece that stopped growing is a flake cut of its own, all of it followed: taken whole as the rest is, with the size of its pieces read off the flake's
    const stopped = new Map<number, number[]>()
    for (const [x, p] of pieceOf) {
      const r = root(p)
      if (r === rest) continue
      const list = stopped.get(r)
      if (list) list.push(x)
      else stopped.set(r, [x])
    }
    for (const [piece, list] of stopped) {
      const ids = Int32Array.from(list).sort()
      const rows: FlakeRows = { ids, area: new Float64Array(ids.length), edge: new Float64Array(ids.length), marks: new Uint8Array(ids.length) }
      ids.forEach((id, w) => {
        let lo = 0, hi = fl.ids.length - 1
        while (lo < hi) {
          const m = (lo + hi) >> 1
          if (fl.ids[m]! < id) lo = m + 1
          else hi = m
        }
        rows.area[w] = fl.area[lo]!
        rows.edge[w] = fl.edge[lo]!
        rows.marks[w] = fl.marks[lo]!
      })
      const part: Flake = {
        ...rows, killers: new Int32Array(0), flat: false, scan: 0, killedAt: -1, epoch: kept.epoch, state: CUT, cut: new Set(), settled: true,
        front: frontOf(piece), apart: null, forward: null, taken: 0,
      }
      for (const id of ids) map.set(id * LEVELS + lv, part)
      fl.apart ??= new Set()
      for (const id of ids) fl.apart.add(id)
    }
    fl.settled = true
    if (rest < 0) {
      fl.state = DROPPED
      return
    }
    fl.front = frontOf(rest)
  }
  // the triangles cut beside what is left of a cut flake, once that is known to be one piece; none for a flake given up
  const leftOf = (fi: 0 | 1, fl: Flake, lv: number): readonly number[] | null => {
    if (!fl.settled) settle(fi, fl, lv)
    return fl.state === CUT ? fl.front : null
  }
  // the triangles of a flake taken whole into another, less those cut and the small pieces split off
  const keptOf = (fl: Flake): FlakeRows => {
    const cut = fl.cut!, apart = fl.apart
    const gone = (id: number): boolean => cut.has(id) || (apart !== null && apart.has(id))
    let n = 0
    for (let w = 0; w < fl.ids.length; w++) if (!gone(fl.ids[w]!)) n++
    const out = { ids: new Int32Array(n), area: new Float64Array(n), edge: new Float64Array(n), marks: new Uint8Array(n) }
    for (let w = 0, k = 0; w < fl.ids.length; w++) {
      if (gone(fl.ids[w]!)) continue
      out.ids[k] = fl.ids[w]!
      out.area[k] = fl.area[w]!
      out.edge[k] = fl.edge[w]!
      out.marks[k] = fl.marks[w]!
      k++
    }
    return out
  }
  const flakeOf = (fi: 0 | 1, start: number, lv: number): Flake => {
    const map = flakes[fi]
    const known = flakeAt(map, start * LEVELS + lv)
    if (known && known.state === VALID) return known
    const seen = new Set<number>()
    const stack: number[] = []
    const taken: Flake[] = []
    const token = ++kept.floods
    // a triangle of a flake the gaps cut, not cut itself: what is left of that flake comes whole, and the triangles cut beside it are followed
    const take = (other: number): boolean => {
      let fl = flakeAt(map, other * LEVELS + lv)
      // (looking at what is left may split this triangle off into a piece of its own: then that piece is the one taken)
      while (fl && fl.state === CUT && !fl.settled) {
        leftOf(fi, fl, lv)
        fl = flakeAt(map, other * LEVELS + lv)
      }
      if (!fl || fl.state !== CUT) return false
      if (fl.taken === token) return true
      fl.taken = token
      taken.push(fl)
      for (const y of fl.front!) reach(y)
      return true
    }
    const reach = (other: number): void => {
      if (seen.has(other) || take(other)) return
      seen.add(other)
      stack.push(other)
    }
    reach(start)
    while (stack.length > 0) {
      const id = stack.pop()!
      kept.flooded++
      joined(fi, id, lv, reach)
    }
    // the triangles followed, each sized and marked, and those of the flakes taken whole, in their order
    const fl = faces[fi], other = (1 - fi) as 0 | 1
    const F = (g: number): number => field(fi, g)
    const own = Int32Array.from(seen).sort()
    let parts: FlakeRows[] = [{ ids: own, area: new Float64Array(own.length), edge: new Float64Array(own.length), marks: new Uint8Array(own.length) }]
    own.forEach((id, w) => {
      const t = grid.triOf(id)
      const [a, p] = pieceSize(fi, t, id, lv, F)
      parts[0]!.area[w] = a
      parts[0]!.edge[w] = p
      let m = t.some((g) => fl.cuts[lv]! > (fl.out === 1 ? cell(g).floorOut : cell(g).floorIn)) ? DEEP : 0
      // (the other face there, as deep as it may be drawn: a flat of its deepest level, or its rough face; short of the wall, this triangle never stops the flake)
      let most = -Infinity
      for (const g of t) most = Math.max(most, rough(other, g), faces[other].cuts[Math.floor(field(other, g))] ?? NaN)
      if (!(fl.cuts[lv]! + most < f.wall * 0.96)) m |= KILLER
      parts[0]!.marks[w] = m
    })
    for (const t of taken) parts.push(keptOf(t))
    while (parts.length > 1) {
      const next: FlakeRows[] = []
      for (let w = 0; w + 1 < parts.length; w += 2) next.push(mergeParts(parts[w]!, parts[w + 1]!))
      if (parts.length % 2) next.push(parts[parts.length - 1]!)
      parts = next
    }
    const all = parts[0]!
    let area = 0, edge = 0, deep = false, killers = 0
    for (let w = 0; w < all.ids.length; w++) {
      area += all.area[w]!
      edge += all.edge[w]!
      if (all.marks[w]! & DEEP) deep = true
      if (all.marks[w]! & KILLER) killers++
    }
    const ks = new Int32Array(killers)
    for (let w = 0, k = 0; w < all.ids.length; w++) if (all.marks[w]! & KILLER) ks[k++] = all.ids[w]!
    const flake: Flake = {
      ...all, killers: ks, flat: area >= 1.02 * Math.PI * STONE ** 2 && (2 * area) / edge >= 1.02 * FLAKE_WIDE && !deep,
      scan: 0, killedAt: -1, epoch: kept.epoch, state: VALID, cut: null, settled: false, front: null, apart: null, forward: null, taken: 0,
    }
    for (const id of own) map.set(id * LEVELS + lv, flake)
    for (const t of taken) {
      t.forward = flake
      t.cut = null
      t.front = null
      t.apart = null
    }
    return flake
  }
  // whether the flake `lv` of face `fi` in the triangle `id` is a flat as the pass found it when it came to the triangle `before`
  const flatBefore = (fi: 0 | 1, id: number, lv: number, before: number): boolean => {
    if (lv === 0) return true
    const flake = flakeOf(fi, id, lv)
    if (!flake.flat) return false
    passTo(fi, lv, flake, before)
    return flake.killedAt < 0 || flake.killedAt >= before
  }
  // the pass over the flake's triangles before `before`: in each, it stops being a flat where it and the deepest of the other face there (as that was then) meet through
  // the wall. It asks only the triangles where the other face may come that close (`killers`), the pass starting over each round asked (the other face may have changed)
  const passTo = (fi: 0 | 1, lv: number, flake: Flake, before: number): void => {
    if (flake.epoch !== kept.epoch) {
      flake.epoch = kept.epoch
      flake.scan = 0
      flake.killedAt = -1
    }
    const other = (1 - fi) as 0 | 1
    const cuts = faces[other].cuts
    while (flake.killedAt < 0 && flake.scan < flake.killers.length && flake.killers[flake.scan]! < before) {
      const id = flake.killers[flake.scan]!
      const t = grid.triOf(id)
      const ft = t.map((g) => field(other, g))
      let d = Math.max(...t.map((g) => rough(other, g)))
      for (let l = Math.floor(Math.min(...ft)); l <= Math.floor(Math.max(...ft)); l++) if (flatBefore(other, id, l, id)) d = Math.max(d, cuts[l]!)
      if (faces[fi].cuts[lv]! + d >= f.wall * 0.96) flake.killedAt = id
      flake.scan++
    }
  }
  return { cell, field, rough, whole, edgeTris, pointTris, flatAt: (fi, id, lv) => flatBefore(fi, id, lv, Infinity) }
}

/**
 * One side (`k`) of the broken stretch drawn into `o`: each face sunk where the craters and the broken edges of the holes take it, open where the two faces meet through
 * the wall, and the ends of the tube inside the stretch. `only` (row, column of the side) leaves out the cells it does not want: the triangles drawn are those of the
 * whole side, in its order, without the rest. `span` (first and last row `only` wants) keeps the walk to those rows.
 */
const drawSide = (grid: StretchGrid, st: Stretch, k: number, o: TubeOut, only?: (i: number, j: number) => boolean, span?: readonly [number, number]): void => {
  const { f, rows, cols, total, gi, rowY, faces, sunk } = grid
  const { n, h, wall, angle, outerAt, innerAt } = f
  const { vertex, index } = o
  const s0 = Math.sin(angle(k)), c0 = Math.cos(angle(k)), s1 = Math.sin(angle(k + 1)), c1 = Math.cos(angle(k + 1))
  const at = (i: number, j: number): number => i * (cols + 1) + j
  // each point of the grid on the side's flat face (`x`, `z` a share of the radius, `u` across the side), the point of the stretch all round it is, and whether
  // the wall is open there
  const localAt = (a: number): number => gi(Math.floor(a / (cols + 1)), k * cols + (a % (cols + 1)))
  const bases: Array<readonly [number, number, number, number] | undefined> = []
  const baseAt = (a: number): readonly [number, number, number, number] => {
    let b = bases[a]
    if (!b) {
      // a point of the side's flat face, as the plain wall is drawn (on the chord between its corners, `x`, `z` a share of the radius)
      const t = (a % (cols + 1)) / cols
      b = [s0 + (s1 - s0) * t, rowY(Math.floor(a / (cols + 1))), c0 + (c1 - c0) * t, t]
      bases[a] = b
    }
    return b
  }
  const openAt = (a: number): boolean => st.cell(localAt(a)).open
  // the normal of the side's flat face, leaning by the taper
  const slope = (outerAt(-h / 2) - outerAt(h / 2)) / h
  const m = Math.hypot((s0 + s1) / 2, (c0 + c1) / 2)
  const ux = (s0 + s1) / 2 / m, uz = (c0 + c1) / 2 / m
  const tilt = Math.hypot(1, slope * m)
  /**
   * A point of a face: where it is (`b` on the side's flat face, a share of the radius), its `u` across the side, the flat it lies on (-1: as the face is sunk
   * there, off the flats), and what names it.
   */
  interface Point {
    readonly p: readonly [number, number, number]
    readonly b: readonly number[]
    readonly u: number
    readonly flat: number
    readonly key: string
  }
  const lerp = (A: readonly number[], B: readonly number[], t: number): [number, number, number, number] => [A[0]! + (B[0]! - A[0]!) * t, A[1]! + (B[1]! - A[1]!) * t, A[2]! + (B[2]! - A[2]!) * t, A[3]! + (B[3]! - A[3]!) * t]
  const tid = (i: number, j: number, half: number): number => (i * total + k * cols + j) * 2 + half
  // (each edge's crossing of the breach's edge, found once for both faces and the ends)
  const rims = new Map<string, Point>()
  // the points of a face (`fi`: 0 outward, 1 into the bore) on this side: a spot of a piece as drawn on its flat or rough, and the face's outline along an edge
  const pointsOf = (fi: 0 | 1) => {
    const fl = faces[fi]
    const F = (g: number): number => st.field(fi, localAt(g))
    // a spot on the flat `lv` (`flat`) or as the face is sunk there
    const place = (S: Spot, lv: number, onFlat: boolean): Point => {
      const w = S.g === S.o ? 0 : (S.cut - F(S.g)) / (F(S.o) - F(S.g))
      const b = lerp(baseAt(S.g), baseAt(S.o), w)
      const d = onFlat ? fl.cuts[lv]! : st.rough(fi, localAt(S.g)) + (st.rough(fi, localAt(S.o)) - st.rough(fi, localAt(S.g))) * w
      const radius = fl.out === 1 ? outerAt(b[1]) - d : innerAt(b[1]) + d
      const key = S.g === S.o ? `${S.g}` : `${S.g}:${S.o}:${S.cut}`
      return { p: [b[0] * radius, b[1], b[2] * radius], b, u: b[3], flat: onFlat ? lv : -1, key: onFlat ? key : `${key}~` }
    }
    // whether the flake `lv` is drawn as a flat along the edge from `g` to `o` and at the point `g` (as the whole triangles there draw it; rough off them)
    const flatAlong = (g: number, o: number, lv: number): boolean => {
      if (lv === 0) return true
      const id = st.edgeTris(localAt(g), localAt(o)).find(st.whole)
      return id !== undefined && st.flatAt(fi, id, lv)
    }
    const flatOn = (g: number): boolean => {
      const lv = Math.floor(F(g))
      if (lv === 0) return true
      const id = st.pointTris(localAt(g)).find(st.whole)
      return id !== undefined && st.flatAt(fi, id, lv)
    }
    const corner = (g: number): Point => place({ g, o: g, cut: 0, edges: [] }, Math.floor(F(g)), flatOn(g))
    // where the edge from the point `g` to `o` passes the breach's edge (one open, the other not): both faces end there, on the line where their cones met
    // (found on the wall itself, not between the two points of the grid: the faces' cones fall steeply to the floors, so a line drawn between the grid's
    // values would hug its points and step along its rows)
    const rim = (g: number, o: number): Point => {
      const a = Math.min(g, o), b = Math.max(g, o)
      const key = `o${a}:${b}`
      const known = rims.get(key)
      if (known) return known
      let lo = 0, hi = 1
      for (let w = 0; w < 10; w++) {
        const mid = (lo + hi) / 2
        const q = lerp(baseAt(a), baseAt(b), mid)
        if (sunk(Math.atan2(q[0], q[2]), q[1]).open === openAt(a)) lo = mid
        else hi = mid
      }
      const q = lerp(baseAt(a), baseAt(b), (lo + hi) / 2)
      const radius = outerAt(q[1]) - wall * sunk(Math.atan2(q[0], q[2]), q[1]).frac
      const point: Point = { p: [q[0] * radius, q[1], q[2] * radius], b: q, u: q[3], flat: -1, key }
      rims.set(key, point)
      return point
    }
    // the face's outline along the edge from `g` to `o`, `g` itself first where the wall stays there: where the field passes a level, the step between the
    // two flakes (one point where both are rough)
    const along = (g: number, o: number): Point[] => {
      if (openAt(g)) return openAt(o) ? [] : [rim(g, o)]
      if (openAt(o)) return [corner(g), rim(g, o)]
      const points = [corner(g)]
      const lines: number[] = []
      for (let cut = Math.floor(Math.min(F(g), F(o))) + 1; cut <= Math.floor(Math.max(F(g), F(o))); cut++) lines.push(cut)
      if (F(o) < F(g)) lines.reverse()
      for (const cut of lines) {
        const S: Spot = { g: Math.min(g, o), o: Math.max(g, o), cut, edges: [] }
        const [first, then] = F(o) > F(g) ? [cut - 1, cut] : [cut, cut - 1]
        const a = flatAlong(g, o, first), b = flatAlong(g, o, then)
        points.push(place(S, first, a))
        if (a || b) points.push(place(S, then, b))
      }
      return points
    }
    return { F, place, along, corner }
  }
  const sides = [pointsOf(0), pointsOf(1)] as const
  const face = (fi: 0 | 1): void => {
    const out = fi === 0 ? 1 : -1
    const fx = (out * ux) / tilt, fy = (out * slope * m) / tilt, fz = (out * uz) / tilt
    const rl = Math.hypot(1, slope)
    // the normal the plain wall is shaded with at a point (`side`: round, leaning by the taper)
    const round = (p: readonly number[]): [number, number, number] => {
      const across = Math.hypot(p[0]!, p[2]!) || 1
      return [(out * p[0]!) / across / rl, (out * slope) / rl, (out * p[2]!) / across / rl]
    }
    const { F, place, along } = sides[fi]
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
    // a broken face between flats (the riser of a flake, the face falling into the opening, the rough face where no flat is) is a facet of its own: shaded by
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
    const last = span ? span[1] : rows - 1
    for (let i = span ? span[0] : 0; i <= last; i++) {
      for (let j = 0; j < cols; j++) {
        if (only && !only(i, j)) continue
        // top-left, bottom-left, top-right, bottom-right, as `side` lays a band; a triangle wholly where the wall is open is not drawn
        const a = at(i + 1, j), b = at(i, j), c = at(i + 1, j + 1), d = at(i, j + 1)
        const tri = (p: number, q: number, r: number, half: number): void => {
          if (openAt(p) && openAt(q) && openAt(r)) return
          const id = tid(i, j, half)
          const corners = out === 1 ? [p, q, r] : [p, r, q]
          if (st.whole(id)) {
            // cut along the lines where the field passes a whole level (the line runs between the points of the grid, as the fracture does, not along their
            // rows and columns): each piece on its flake's flat or rough as the face is sunk, and between two the riser where the flake broke off
            const fc = corners.map(F)
            for (let lv = Math.floor(Math.min(...fc)); lv <= Math.floor(Math.max(...fc)); lv++) {
              const poly = pieceOf(corners, F, lv)
              const here = st.flatAt(fi, id, lv)
              const ps = poly.map((S) => place(S, lv, here))
              if (here) flatPiece(ps)
              else fan(ps, 0)
              // the riser up from the next flake, under the line where this one ends (laid against this one's edge along it)
              if (lv === Math.floor(Math.max(...fc))) continue
              const next = st.flatAt(fi, id, lv + 1)
              if (!here && !next) continue
              for (let w = 0; w < poly.length; w++) {
                const X = poly[w]!, Y = poly[(w + 1) % poly.length]!
                if (X.cut !== lv + 1 || Y.cut !== lv + 1) continue
                const Xd = place(X, lv + 1, next), Yd = place(Y, lv + 1, next)
                facet(ps[(w + 1) % poly.length]!, ps[w]!, Xd)
                facet(ps[(w + 1) % poly.length]!, Xd, Yd)
              }
            }
            return
          }
          // a triangle with a point where the wall is open: a fan of facets from where its edge meets the breach's to its outline, which steps where an edge
          // crosses a line of flakes (as the triangle beside it does)
          const ring: Point[] = []
          for (let e = 0; e < 3; e++) {
            for (const X of along(corners[e]!, corners[(e + 1) % 3]!)) {
              const last = ring[ring.length - 1]
              if (!last || last.p[0] !== X.p[0] || last.p[1] !== X.p[1] || last.p[2] !== X.p[2]) ring.push(X)
            }
          }
          fan(ring, Math.max(0, ring.findIndex((q) => q.key.startsWith('o'))))
        }
        tri(a, b, c, 0)
        tri(b, d, c, 1)
      }
    }
  }
  face(0)
  face(1)
  // an end of the tube inside the broken stretch: the ring of the wall between the two faces, where they have not met, its edges stepping as each face's
  // outline does there (the face's flakes cross the end where they cross its last row)
  const end = (i: number, up: 1 | -1): void => {
    const rimR = outerAt(i === 0 ? grid.y0 : grid.y1)
    const same = (P: Point, Q: Point): boolean => P.p[0] === Q.p[0] && P.p[1] === Q.p[1] && P.p[2] === Q.p[2]
    const cap = (P: Point, Q: Point, R: Point): void => {
      // (where the wall opens at the end the two outlines finish on one point: no triangle between it and itself)
      if (same(P, Q) || same(Q, R) || same(R, P)) return
      // laid facing up (or down) whichever way round the three come
      const turn = (Q.p[2] - P.p[2]) * (R.p[0] - P.p[0]) - (Q.p[0] - P.p[0]) * (R.p[2] - P.p[2])
      for (const X of turn * up >= 0 ? [P, Q, R] : [P, R, Q]) index.push(vertex(X.p[0], X.p[1], X.p[2], 0, up, 0, 0.5 + (0.5 * X.p[0]) / rimR, 0.5 + (0.5 * X.p[2]) / rimR))
    }
    for (let j = 0; j < cols; j++) {
      if (only && !only(i === 0 ? 0 : rows - 1, j)) continue
      const g = at(i, j), o = at(i, j + 1)
      if (openAt(g) && openAt(o)) continue
      // the two faces' outlines across the side, zipped together along it
      const [O, Q] = sides.map((fs) => [...fs.along(g, o), ...(openAt(o) ? [] : [fs.corner(o)])]) as [Point[], Point[]]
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
  if (grid.y1 >= h / 2 - 1e-6) end(rows, 1)
  if (grid.y0 <= -h / 2 + 1e-6) end(0, -1)
}

/**
 * The tube drawn into `o`: its plain bands and ends, then each side of its broken stretch. `pick`, given the grid of the stretch, says how the stretch is read and which
 * of its sides and cells are drawn (`tubeArraysNear`); without it every side is drawn whole (`tubeArrays`).
 */
const drawTube = (f: TubeFrame, o: TubeOut, pick?: (grid: StretchGrid) => { readonly st: Stretch; readonly sides: readonly number[]; readonly only: (k: number, i: number, j: number) => boolean; readonly span: readonly [number, number] }, made?: StretchGrid): void => {
  const { h } = f
  const [lo, hi] = stretchOf(f)
  if (!(hi > lo)) {
    side(f, o, 1, -h / 2, h / 2)
    side(f, o, -1, -h / 2, h / 2)
    ring(f, o, h / 2, 1)
    ring(f, o, -h / 2, -1)
    return
  }
  if (lo > -h / 2 + 1e-6) {
    side(f, o, 1, -h / 2, lo)
    side(f, o, -1, -h / 2, lo)
    ring(f, o, -h / 2, -1)
  }
  if (hi < h / 2 - 1e-6) {
    side(f, o, 1, hi, h / 2)
    side(f, o, -1, hi, h / 2)
    ring(f, o, h / 2, 1)
  }
  const grid = made ?? stretchGrid(f, lo, hi)
  if (!pick) {
    const st = wholeStretch(grid)
    for (let k = 0; k < f.n; k++) drawSide(grid, st, k, o)
    return
  }
  const { st, sides, only, span } = pick(grid)
  for (const k of sides) drawSide(grid, st, k, o, (i, j) => only(k, i, j), span)
}

/**
 * The geometry of a tube: its outer face, the face of its bore, and its two ends rings of its wall with the bore open. Each face has its own normals, so the edges
 * stay sharp. With `gaps`, the stretch they reach is drawn in fine rows and columns: each face sinks where a crater or the broken edge of a hole takes it, and where
 * the two faces meet through the wall the wall is open, the bore showing; the faces meet on the edge, so the broken wall closes itself. `userData.tube` keeps what it
 * was built from.
 */
export function tubeArrays(tube: TubeShape, gaps?: TubeGaps): TubeArrays {
  const o = tubeOut()
  drawTube(frameOf(tube, gaps), o)
  return arraysOf(o)
}

/** Columns and rows past those a segment crosses that are read too: a point of a triangle never lies outside its cell, this is only room for the rounding. */
const NEAR_MARGIN = 1

/**
 * The triangles of a tube's drawing a segment may meet (`from` to `to`, in the frame of the tube's geometry, its `offset` in it), as `tubeArrays` lays them, in its
 * order, with the very numbers it gives them: its plain bands and ends whole, and of its broken stretch only the cells round where the segment crosses the wall.
 * What the stretch's points and flakes are there is read from the gaps alone (the flakes that reach there followed across the stretch as far as they go), not from
 * the whole stretch drawn. So a ray cast on these meets what it meets on the tube drawn (`tubeArrays`), at the same point with the same face, for a fraction of the
 * build: what reads where a round meets a tube asked of a worker reads it here, without drawing the tube (CLAUDE.md §14). Its index numbers its own vertices.
 * With `reach` (metres) it lays too the cells within that of the segment: the face under a mark laid on the tube, round where it is laid.
 */
export function tubeArraysNear(tube: TubeShape, gaps: TubeGaps | undefined, from: readonly [number, number, number], to: readonly [number, number, number], reach = 0): TubeArrays {
  return tubeNearReader(tube, gaps).near(from, to, reach)
}

/** The turn of each column of a stretch from +z towards +x, where its points lie on the sides' chords (the drawing's points lie on the lines out from them): it depends on the grid alone, so it is made once. */
const gridTurns = new WeakMap<StretchGrid, readonly number[]>()
const turnsOf = (f: TubeFrame, grid: StretchGrid): readonly number[] => {
  const known = gridTurns.get(grid)
  if (known) return known
  const { cols, total } = grid
  const { angle } = f
  const turnOf = (J: number): number => {
    const k = Math.floor(J / cols), t = (J % cols) / cols
    const a = Math.atan2(Math.sin(angle(k)) + (Math.sin(angle(k + 1)) - Math.sin(angle(k))) * t, Math.cos(angle(k)) + (Math.cos(angle(k + 1)) - Math.cos(angle(k))) * t)
    return a < 0 ? a + Math.PI * 2 : a
  }
  const turns: number[] = []
  for (let J = 0; J <= total; J++) turns.push(turnOf(J % total))
  gridTurns.set(grid, turns)
  return turns
}

/** The sides and cells of the broken stretch (`grid`) the segment `from` to `to` (the frame of the tube's geometry, `offset` in it) may meet, or within `reach` of it. */
const nearCells = (f: TubeFrame, grid: StretchGrid, offset: number, from: readonly [number, number, number], to: readonly [number, number, number], reach: number): { readonly sides: readonly number[]; readonly only: (k: number, i: number, j: number) => boolean; readonly span: readonly [number, number] } => {
  const fx = from[0], fy = from[1] - offset, fz = from[2]
  const dx = to[0] - fx, dy = to[1] - offset - fy, dz = to[2] - fz
  const { h, wall, n } = f
  const { rows, cols, total, y0, y1 } = grid
  // what the stretch's triangles can reach: no point of them is farther from the axis than the outer face plus the deepest a face is sunk into the other, nor
  // nearer than the bore less that (a triangle's middle is nearer than its corners by at most the cosine of half a side)
  const sunkMost = wall + AGGREGATE + STONE
  const rMax = Math.max(f.outerAt(-h / 2), f.outerAt(h / 2)) + sunkMost
  const rMin = Math.max(0, Math.min(f.innerAt(-h / 2), f.innerAt(h / 2)) - sunkMost) * Math.cos(Math.PI / n)
  const row = (y1 - y0) / rows
  // the parts of the segment (shares of it) within the band of the stretch and within `r` of the axis, or past it
  const between = (lo: number, hi: number, a: number, b: number): [number, number] | null => {
    if (Math.abs(b) < 1e-15) return a >= lo && a <= hi ? [0, 1] : null
    const t0 = (lo - a) / b, t1 = (hi - a) / b
    return [Math.min(t0, t1), Math.max(t0, t1)]
  }
  const within = (r: number): [number, number] | null => {
    const qa = dx * dx + dz * dz, qb = fx * dx + fz * dz, qc = fx * fx + fz * fz - r * r
    if (qa < 1e-15) return qc <= 0 ? [0, 1] : null
    const disc = qb * qb - qa * qc
    if (disc < 0) return null
    const root = Math.sqrt(disc)
    return [(-qb - root) / qa, (-qb + root) / qa]
  }
  const band = between(y0 - row - reach, y1 + row + reach, fy, dy)
  const near = within(rMax + reach)
  const spans: Array<[number, number]> = []
  if (band && near) {
    const lo = Math.max(0, band[0], near[0]), hi = Math.min(1, band[1], near[1])
    const hollow = rMin - reach > 0 ? within(rMin - reach) : null
    if (hi >= lo) {
      if (!hollow || hollow[1] <= lo || hollow[0] >= hi) spans.push([lo, hi])
      else {
        if (hollow[0] > lo) spans.push([lo, hollow[0]])
        if (hollow[1] < hi) spans.push([hollow[1], hi])
      }
    }
  }
  const turns = turnsOf(f, grid)
  const TAU = Math.PI * 2
  const mod = (x: number): number => ((x % TAU) + TAU) % TAU
  const marked = new Uint8Array(total)
  const rowsOf: Array<readonly [number, number, Uint8Array]> = []
  let firstRow = rows, lastRow = -1
  for (const [u0, u1] of spans) {
    const ya = fy + dy * u0, yb = fy + dy * u1
    const iLo = Math.max(0, Math.floor((Math.min(ya, yb) - reach - y0) / row) - NEAR_MARGIN)
    const iHi = Math.min(rows - 1, Math.floor((Math.max(ya, yb) + reach - y0) / row) + NEAR_MARGIN)
    if (iHi < iLo) continue
    const columns = new Uint8Array(total)
    const xa = fx + dx * u0, za = fz + dz * u0, xb = fx + dx * u1, zb = fz + dz * u1
    // a span that may pass the axis turns all round; otherwise it turns less than half round, one way, from its first point to its last, and a point within
    // `reach` of it is turned at most `aside` past either end: the asin of `reach` over the farther from the axis of the two, so over the nearer the span comes
    // to it or `rMin`, whichever is farther (a mark's read round the outer face is not taken all round because the bore less a wall is nearer than its reach)
    const ex = xb - xa, ez = zb - za
    const e2 = ex * ex + ez * ez
    const u = e2 < 1e-15 ? 0 : Math.min(1, Math.max(0, -(xa * ex + za * ez) / e2))
    const inner = Math.max(rMin, Math.hypot(xa + ex * u, za + ez * u))
    const all = inner <= reach + 1e-9
    const aside = all ? 0 : Math.asin(reach / inner)
    const start = mod(Math.atan2(xa, za))
    const sweep = turnBetween(Math.atan2(xb, zb), Math.atan2(xa, za))
    const from0 = mod((sweep < 0 ? start + sweep : start) - aside)
    const length = Math.abs(sweep) + 2 * aside + 1e-9
    for (let J = 0; J < total; J++) {
      const width = mod(turns[J + 1]! - turns[J]!)
      if (!all && mod(turns[J]! - from0) > length && mod(from0 - turns[J]!) > width + 1e-9) continue
      for (let m = -NEAR_MARGIN; m <= NEAR_MARGIN; m++) columns[(((J + m) % total) + total) % total] = 1
    }
    for (let J = 0; J < total; J++) if (columns[J]) marked[J] = 1
    rowsOf.push([iLo, iHi, columns])
    firstRow = Math.min(firstRow, iLo)
    lastRow = Math.max(lastRow, iHi)
  }
  const sides: number[] = []
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < cols; j++) {
      if (!marked[k * cols + j]) continue
      sides.push(k)
      break
    }
  }
  const only = (k: number, i: number, j: number): boolean => rowsOf.some(([iLo, iHi, columns]) => i >= iLo && i <= iHi && columns[k * cols + j] === 1)
  return { sides, only, span: [firstRow, lastRow] }
}

/**
 * A tube asked with its gaps, read near segments (`near`: what `tubeArraysNear` gives, the same bytes) as many times as it is asked: what it read of the broken stretch
 * (its points, each flake followed across it) is kept from one read to the next, so a flake is followed once for the tube asked, not once a read. Given the reader of
 * the gaps asked of the same tube `before` (gaps only grow: the craters and holes of `before` and more), it takes over what that one read wherever the gaps added do
 * not reach (a crater 1.35 of its radius round it, `stretchGrid`'s `sunk`; a hole its scab's reach and the wall's), so a round costs the flakes round it, not the whole
 * stretch broken; with another shape, other gaps, or another stretch (a gap that reaches past it) it starts over. Either way `before` is left with nothing kept (it
 * still reads, from the start). `flooded`: how many triangles its flakes were followed through, `sized`: how many pieces of them it sized, for the tests.
 */
export interface TubeNearReader {
  readonly tube: TubeShape
  readonly gaps: TubeGaps | undefined
  readonly flooded: number
  readonly sized: number
  near(from: readonly [number, number, number], to: readonly [number, number, number], reach?: number): TubeArrays
}

/** What a reader keeps: its frame, the grid of its broken stretch (null when nothing is broken), what it read of it and the stretch reading through that. */
interface NearState {
  readonly f: TubeFrame
  readonly grid: StretchGrid | null
  kept: AskedCache | null
  st: Stretch | null
}

const nearStates = new WeakMap<TubeNearReader, NearState>()

export function tubeNearReader(tube: TubeShape, gaps: TubeGaps | undefined, before?: TubeNearReader): TubeNearReader {
  const f = frameOf(tube, gaps)
  const [lo, hi] = stretchOf(f)
  const grid = hi > lo ? stretchGrid(f, lo, hi) : null
  const prior = before ? nearStates.get(before) : undefined
  const state: NearState = { f, grid, kept: prior && grid ? carried(before!.tube, prior, tube, grid) : null, st: null }
  // (what `before` kept is this reader's now, or no one's: one reader of a tube holds what was read of it. Safe: `tubeReaderOf` swaps the reader for this one, so `before`
  // is no longer asked; if it were, it would read again, lazily, as a fresh one: only slower, the same triangles)
  if (prior) {
    prior.kept = null
    prior.st = null
  }
  const offset = tube.offset ?? 0
  const reader: TubeNearReader = {
    tube,
    gaps,
    get flooded() {
      return state.kept?.flooded ?? 0
    },
    get sized() {
      return state.kept?.sized ?? 0
    },
    near(from, to, reach = 0) {
      const o = tubeOut()
      drawTube(f, o, (g) => ({ st: (state.st ??= askedStretch(g, (state.kept ??= askedCache(g)))), ...nearCells(f, g, offset, from, to, reach) }), grid ?? undefined)
      return arraysOf(o)
    },
  }
  nearStates.set(reader, state)
  return reader
}

const sameShape = (a: TubeShape, b: TubeShape): boolean =>
  a.radiusTop === b.radiusTop && a.radiusBottom === b.radiusBottom && a.height === b.height && a.segments === b.segments && a.wall === b.wall && (a.offset ?? 0) === (b.offset ?? 0)

const sameHole = (a: TubeHole, b: TubeHole): boolean => a.angle === b.angle && a.width === b.width && a.y0 === b.y0 && a.y1 === b.y1

const sameCrater = (a: TubeCrater, b: TubeCrater): boolean =>
  a.angle === b.angle && a.y === b.y && a.radius === b.radius && a.depth === b.depth && a.face === b.face && a.seed === b.seed && a.exit === b.exit && a.caliber === b.caliber && a.penetration === b.penetration

/** The points of a stretch a gap may change: rows `i0` to `i1`, and by column all round whether it is in it. */
interface Reach {
  readonly i0: number
  readonly i1: number
  readonly cols: Uint8Array
}

/**
 * The points of `grid` within `across` (metres, along the wall at the radius `radius` gives) of the turn `angle` and within `up` of the height `y`, with a row and a
 * hair of room for the rounding: never fewer than a gap there changes.
 */
const reachOf = (grid: StretchGrid, angle: number, y: number, across: number, up: number, radius: (y: number) => number): Reach | null => {
  const { y0, y1, rows, total } = grid
  const row = (y1 - y0) / rows
  const i0 = Math.max(0, Math.floor((y - up - y0) / row) - 1)
  const i1 = Math.min(rows, Math.ceil((y + up - y0) / row) + 1)
  if (i1 < i0) return null
  const ya = Math.max(y0, y - up), yb = Math.min(y1, y + up)
  const least = Math.min(radius(ya), radius(yb))
  const cols = new Uint8Array(total)
  const turn = least > 0 ? across / least : Infinity
  for (let J = 0; J < total; J++) {
    const [x, , z] = grid.baseOf(J)
    if (turn >= Math.PI || Math.abs(turnBetween(Math.atan2(x, z), angle)) <= turn * (1 + 1e-6) + 1e-9) cols[J] = 1
  }
  return { i0, i1, cols }
}

/**
 * What the reader of the gaps `prior` read that the reader of `tube` (`grid` its stretch) reads the same: none (null) unless `tube` is `was` with gaps that only add to
 * its gaps over the same stretch. A point is kept where no gap added (nor a hole a round now went through) reaches it; a flake where none reaches a point of its
 * triangles or of those round them (what following it and sizing it read). The pass over each flake kept starts over: whether it stays a flat depends on the other
 * face's flakes, which may have changed.
 */
const carried = (was: TubeShape, prior: NearState, tube: TubeShape, grid: StretchGrid): AskedCache | null => {
  const old = prior.grid
  if (!old || !sameShape(was, tube) || old.y0 !== grid.y0 || old.y1 !== grid.y1 || old.rows !== grid.rows) return null
  const pf = prior.f, f = grid.f
  if (f.holes.length < pf.holes.length || f.craters.length < pf.craters.length) return null
  if (!pf.holes.every((h, i) => sameHole(h, f.holes[i]!)) || !pf.craters.every((c, i) => sameCrater(c, f.craters[i]!))) return null
  const reaches: Reach[] = []
  const add = (r: Reach | null): void => {
    if (r) reaches.push(r)
  }
  const { wall } = f
  for (const c of f.craters.slice(pf.craters.length)) {
    // (`sunk` passes a crater from 1.35 of its radius round it, measured on the face it is in)
    const R = c.radius * 1.35
    add(reachOf(grid, c.angle, c.y, R, R, c.face === 1 ? f.outerAt : f.innerAt))
  }
  f.holes.forEach((h, i) => {
    if (i < pf.holes.length && old.shot[i] === grid.shot[i]) return
    const high = h.y1 - h.y0
    const mid = (y: number): number => f.outerAt(y) - wall / 2
    if (i >= pf.holes.length && grid.shot[i]) {
      // a new block a round went through (its craters in it) changes the wall only inside it (`goneShot`: its rounds' cones meet there) and, in a blind breach
      // beside it, the breach's edge: the blur of the blocks gone (`mask`, `HOLE_KERNEL` of it round its middle) and the lips torn into them (`inBlocks`, as far
      // as a lip bites: under 0.65 of the wall and a stone). Its scab's blur (`share`) is a blind breach's only
      add(reachOf(grid, h.angle, (h.y0 + h.y1) / 2, h.width / 2, high / 2, mid))
      const least = Math.min(mid(-f.h / 2), mid(f.h / 2))
      const bite = wall + STONE
      f.holes.forEach((b, j) => {
        if (grid.shot[j] || j === i) return
        const across = b.width / 2 + Math.max(((1 + HOLE_KERNEL) / 2) * h.width, h.width / 2 + bite)
        const up = (b.y1 - b.y0) / 2 + Math.max(((1 + HOLE_KERNEL) / 2) * high, high / 2 + bite)
        if (Math.abs(turnBetween(b.angle, h.angle)) * least > across || Math.abs((b.y0 + b.y1) / 2 - (h.y0 + h.y1) / 2) > up) return
        add(reachOf(grid, b.angle, (b.y0 + b.y1) / 2, b.width / 2, (b.y1 - b.y0) / 2, mid))
      })
      return
    }
    // (a blind hole, or one a round now went through, reaches its scab's blur, `SPALL_KERNEL` of it, moved by the edge's noise, and a broken edge's lips as deep
    // as the wall round it)
    const more = wall + STONE + 2 * HOLE_WARP
    add(reachOf(grid, h.angle, (h.y0 + h.y1) / 2, ((1 + SPALL_KERNEL) / 2) * h.width + more, ((1 + SPALL_KERNEL) / 2) * high + more, mid))
  })
  const kept = prior.kept
  if (!kept) return null
  const { rows, total, levels: LEVELS } = grid
  // the points a gap added reaches are read again
  for (const r of reaches) {
    for (let i = r.i0; i <= r.i1; i++) {
      for (let J = 0; J < total; J++) {
        if (!r.cols[J]) continue
        const g = i * total + J
        kept.cells[g] = undefined
        for (const fi of [0, 1] as const) {
          kept.fields[fi][g] = NaN
          kept.roughs[fi][g] = NaN
        }
      }
    }
  }
  // and the triangles with a point among them or round one of theirs (what the wall staying in a triangle, a flake's way across it and its piece's size read)
  const touched = new Uint8Array(rows * total * 2)
  for (const r of reaches) {
    for (let i = Math.max(0, r.i0 - 2); i <= Math.min(rows - 1, r.i1 + 1); i++) {
      for (let J = 0; J < total; J++) {
        let near = false
        for (let m = -1; m <= 2 && !near; m++) near = r.cols[(((J + m) % total) + total) % total] === 1
        if (!near) continue
        for (let half = 0; half < 2; half++) {
          const id = (i * total + J) * 2 + half
          touched[id] = 1
          kept.whole[id] = 0
          for (let lv = 0; lv < LEVELS; lv++) for (const fi of [0, 1] as const) kept.pieces[fi].delete(id * LEVELS + lv)
        }
      }
    }
  }
  // a flake none of whose triangles is touched is the same flake (the pass over it starts over in the round, `passTo`); one they cut keeps what it has left, taken
  // whole into the flake that reaches it where that is one piece (`askedStretch`), however many gaps cut it before it is reached
  for (let id = 0; id < touched.length; id++) {
    if (!touched[id]) continue
    for (const fi of [0, 1] as const) {
      const map = kept.flakes[fi]
      for (let lv = 0; lv < LEVELS; lv++) {
        const key = id * LEVELS + lv
        const fl = flakeAt(map, key)
        if (fl) {
          if (fl.state === VALID) {
            fl.state = CUT
            fl.cut = new Set()
          }
          fl.cut!.add(id)
          fl.settled = false
          fl.front = null
        }
        map.delete(key)
      }
    }
  }
  kept.epoch++
  kept.flooded = 0
  kept.sized = 0
  return kept
}
