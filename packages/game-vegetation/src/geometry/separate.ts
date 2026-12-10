// No two drawn faces of a plant (or of a lot of plants) lie on one plane: leaf cards, branch tubes and fruit placed by chance can come out
// parallel, overlapping and closer than the depth buffer tells apart, and they flicker as the camera moves (z-fighting, CLAUDE.md §13).
// Each connected island of triangles (a leaf card, a fruit, a branch tube: triangles that share a welded vertex) is pushed along the face
// normal, away from the face it fights, until the two are `FACE_GAP` apart; two faces of one island part by moving one face's corners.

/** Faces closer than this (m) are pushed apart: twice the depth precision of the game camera at 30 m (1.07 mm, `GAME_DEPTH_PRECISION`). */
export const FACE_GAP = 0.0022
/** Under 2° apart counts as parallel for the z-fighting detector of game-shapes: faces are parted up to 2.5°, so none sits on its edge. */
const PARALLEL = Math.cos((2.5 * Math.PI) / 180)
/** Pairs are listed up to 4° apart: moving the corners of a face tilts it, and it may come parallel to a face it was not. */
const NEAR_PARALLEL = Math.cos((4 * Math.PI) / 180)
/** Overlaps smaller than this (m²) are not seen. */
const MIN_AREA = 1e-4
/** Cells of the grid the faces are binned in (m). */
const CELL = 0.25
/** A face spanning more cells than this is compared with every face instead of binned. */
const LARGE_CELLS = 512
/** Cells counted on each side of the origin along an axis, and the span of a packed cell key (±256 m at `CELL`). */
const CELL_RANGE = 1024
const CELL_SPAN = 2 * CELL_RANGE
/** Rounds of pushing: a push can bring an island near another. */
const ROUNDS = 16
/** Faces within this (m) are paired once, before the rounds: more than all the rounds can push a face. */
const NEAR = ROUNDS * FACE_GAP * 1.05 + FACE_GAP
/** Cells with more faces than this tell their faces apart by the axes they start in, so each pair is met in its own cell only. */
const GROUPED_CELL = 24
/** Positions closer than this (m) are one vertex for the islands. */
const WELD = 1e-5

/**
 * The triangles of one drawn part: its positions (moved in place), indices, whether its material draws both sides and the index ranges of its
 * pieces (a branch, a leaf cluster, a fruit): islands never span two pieces, so a branch touching its parent still moves on its own.
 */
export type FaceBatch = {
  readonly positions: Float32Array | number[]
  readonly indices: Uint32Array | number[]
  readonly doubleSided: boolean
  readonly pieces?: readonly { readonly indexStart: number; readonly indexCount: number }[]
}

/** Work done by `separateFaces` since the start (tests read it): the pairs of faces it tracks, and the gaps it measured between them over all rounds. */
export const SEPARATE_WORK = { pairs: 0, gapTests: 0 }

type Face = { batch: number; tri: number; island: number; n: [number, number, number]; offset: number; box: [number, number, number, number, number, number] }

/**
 * The welded vertex of each vertex of one batch, numbered from `next` in the order each is first met: vertices of one piece whose positions round to the same `WELD` cell
 * are one. An open-addressed table over the integer cells (a string key per vertex was most of the cost of a lot).
 */
function weldBatch(batch: FaceBatch, next: number): Int32Array {
  const count = batch.positions.length / 3
  const out = new Int32Array(count)
  const pieceOf = new Int32Array(count).fill(-1)
  batch.pieces?.forEach((range, r) => {
    for (let i = range.indexStart; i < range.indexStart + range.indexCount; i++) pieceOf[batch.indices[i]!] = r
  })
  let size = 16
  while (size < count * 2) size *= 2
  const mask = size - 1
  const keys = new Int32Array(size * 4)
  const slots = new Int32Array(size).fill(-1)
  for (let v = 0; v < count; v++) {
    const piece = pieceOf[v]!
    const x = Math.round(batch.positions[v * 3]! / WELD), y = Math.round(batch.positions[v * 3 + 1]! / WELD), z = Math.round(batch.positions[v * 3 + 2]! / WELD)
    let slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(piece, 2654435761)) & mask
    while (slots[slot] !== -1 && (keys[slot * 4] !== piece || keys[slot * 4 + 1] !== x || keys[slot * 4 + 2] !== y || keys[slot * 4 + 3] !== z)) slot = (slot + 1) & mask
    if (slots[slot] === -1) {
      slots[slot] = next++
      keys[slot * 4] = piece
      keys[slot * 4 + 1] = x
      keys[slot * 4 + 2] = y
      keys[slot * 4 + 3] = z
    }
    out[v] = slots[slot]!
  }
  return out
}

/** Union-find over the welded vertices of every batch: the island of each vertex. */
function islandsOf(batches: readonly FaceBatch[]): Int32Array[] {
  const parent: number[] = []
  const find = (a: number): number => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]!]!
    return a
  }
  // a batch never welds to another: each numbers its welded vertices after the ones before it
  const ids = batches.map((batch) => {
    const out = weldBatch(batch, parent.length)
    for (let id = parent.length, last = out.reduce((most, value) => Math.max(most, value), parent.length - 1); id <= last; id++) parent.push(id)
    return out
  })
  batches.forEach((batch, b) => {
    const id = ids[b]!
    for (let t = 0; t + 2 < batch.indices.length; t += 3) {
      const a = find(id[batch.indices[t]!]!)
      for (const k of [1, 2]) {
        const c = find(id[batch.indices[t + k]!]!)
        if (c !== a) parent[c] = a
      }
    }
  })
  return ids.map((id) => id.map((v) => find(v)))
}

const vertexOf = (batch: FaceBatch, v: number): [number, number, number] => [batch.positions[v * 3]!, batch.positions[v * 3 + 1]!, batch.positions[v * 3 + 2]!]

/** Normal, plane offset and bounds of a face from its corners now; false when the triangle is under the least overlap seen (it cannot fight). */
function measure(batches: readonly FaceBatch[], face: Face): boolean {
  const batch = batches[face.batch]!
  const p0 = vertexOf(batch, batch.indices[face.tri]!), p1 = vertexOf(batch, batch.indices[face.tri + 1]!), p2 = vertexOf(batch, batch.indices[face.tri + 2]!)
  const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2]
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
  const l = Math.hypot(nx, ny, nz)
  if (l / 2 < MIN_AREA) return false
  face.n = [nx / l, ny / l, nz / l]
  face.offset = face.n[0] * p0[0] + face.n[1] * p0[1] + face.n[2] * p0[2]
  face.box = [Math.min(p0[0], p1[0], p2[0]), Math.min(p0[1], p1[1], p2[1]), Math.min(p0[2], p1[2], p2[2]), Math.max(p0[0], p1[0], p2[0]), Math.max(p0[1], p1[1], p2[1]), Math.max(p0[2], p1[2], p2[2])]
  return true
}

function facesOf(batches: readonly FaceBatch[], islands: readonly Int32Array[]): Face[] {
  const faces: Face[] = []
  batches.forEach((batch, b) => {
    for (let t = 0; t + 2 < batch.indices.length; t += 3) {
      const face: Face = { batch: b, tri: t, island: islands[b]![batch.indices[t]!]!, n: [0, 0, 0], offset: 0, box: [0, 0, 0, 0, 0, 0] }
      if (measure(batches, face)) faces.push(face)
    }
  })
  return faces
}

type Point = [number, number]
type Push = [number, number, number]

/** Grows `key`'s push the least so it carries at least `by` along `along` (unit), keeping what the earlier fights asked (a projection, so pushes from fights on several sides add up). */
const pushAlong = (pushes: Map<number, Push>, key: number, along: Push, by: number): void => {
  const push = pushes.get(key) ?? [0, 0, 0]
  const short = by - (push[0] * along[0] + push[1] * along[1] + push[2] * along[2])
  if (short <= 0) return
  pushes.set(key, [push[0] + along[0] * short, push[1] + along[1] * short, push[2] + along[2] * short])
}

/** The two axes a face is seen along when its plane is dropped onto the others (the one its normal is largest on is dropped). */
const axesOf = (n: readonly number[]): [number, number] => {
  const ax = Math.abs(n[0]!), ay = Math.abs(n[1]!), az = Math.abs(n[2]!)
  return ax >= ay && ax >= az ? [1, 2] : ay >= az ? [2, 0] : [0, 1]
}

/** The part of polygon `subject` inside triangle `clip` (both counter-clockwise or both clockwise, in 2D). */
function clip(subject: Point[], tri: readonly Point[]): Point[] {
  const sign = (tri[1]![0] - tri[0]![0]) * (tri[2]![1] - tri[0]![1]) - (tri[1]![1] - tri[0]![1]) * (tri[2]![0] - tri[0]![0]) >= 0 ? 1 : -1
  let out = subject
  for (let e = 0; e < 3 && out.length > 0; e++) {
    const a = tri[e]!, b = tri[(e + 1) % 3]!
    const side = (p: Point): number => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]))
    const input = out
    out = []
    for (let i = 0; i < input.length; i++) {
      const p = input[i]!, q = input[(i + 1) % input.length]!
      const sp = side(p), sq = side(q)
      if (sp >= 0) out.push(p)
      if ((sp >= 0) !== (sq >= 0)) {
        const k = sp / (sp - sq)
        out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k])
      }
    }
  }
  return out
}

/** Area (2D) of a polygon, with its centroid and the mean of its corners (the z-fighting detector of game-shapes reads the gap there). */
function areaOf(poly: readonly Point[]): { area: number; centers: Point[] } {
  let a = 0, cx = 0, cy = 0, mx = 0, my = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!, q = poly[(i + 1) % poly.length]!
    const cross = p[0] * q[1] - q[0] * p[1]
    a += cross
    cx += (p[0] + q[0]) * cross
    cy += (p[1] + q[1]) * cross
    mx += p[0] / poly.length
    my += p[1] / poly.length
  }
  if (Math.abs(a) < 1e-14) return { area: 0, centers: [] }
  return { area: Math.abs(a / 2), centers: [[cx / (3 * a), cy / (3 * a)], [mx, my]] }
}

/**
 * How far apart (m) two parallel faces are where they overlap, or null when the overlap (seen along the dropped axis, as the detector does)
 * is too small to be seen. Faces that cross are as far apart as they are at the narrowest of the overlap's centres, read from either face.
 */
function gapOf(batches: readonly FaceBatch[], a: Face, b: Face): number | null {
  const [i, j] = axesOf(a.n)
  const corners = (f: Face): Point[] => {
    const batch = batches[f.batch]!
    return [0, 1, 2].map((k) => {
      const p = vertexOf(batch, batch.indices[f.tri + k]!)
      return [p[i], p[j]] as Point
    })
  }
  const overlap = clip(corners(a), corners(b))
  if (overlap.length < 3) return null
  const { area, centers } = areaOf(overlap)
  if (area < MIN_AREA) return null
  const dropped = 3 - i - j
  /** Distance from the point of `on` above `center` to the plane of `to`. */
  const across = (center: Point, on: Face, to: Face): number => {
    const point: [number, number, number] = [0, 0, 0]
    point[i] = center[0]
    point[j] = center[1]
    point[dropped] = (on.offset - on.n[i]! * center[0] - on.n[j]! * center[1]) / on.n[dropped]!
    return Math.abs(to.n[0] * point[0] + to.n[1] * point[1] + to.n[2] * point[2] - to.offset)
  }
  return Math.min(...centers.flatMap((center) => [across(center, a, b), across(center, b, a)]))
}

/** Whether two faces are parallel (either way round, back to back only when a side is drawn both ways) and their bounds come within `pad`. */
function facesNear(batches: readonly FaceBatch[], a: Face, b: Face, pad: number, parallel = PARALLEL): boolean {
  const facing = a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2]
  if (Math.abs(facing) < parallel) return false
  if (facing < 0 && !batches[a.batch]!.doubleSided && !batches[b.batch]!.doubleSided) return false
  for (let k = 0; k < 3; k++) if (a.box[k]! > b.box[k + 3]! + pad || b.box[k]! > a.box[k + 3]! + pad) return false
  return true
}

/**
 * Pairs of faces that could fight within the rounds (flat list of face indices, two per pair): parallel and within `NEAR` of each other, so the
 * pushes of later rounds (a few mm) are tested on these pairs only.
 */
function nearPairsOf(batches: readonly FaceBatch[], faces: readonly Face[]): number[] {
  const cells = new Map<number, number[]>()
  const large: number[] = []
  const isLarge = new Uint8Array(faces.length)
  const firstCell = new Int32Array(faces.length * 3)
  const cellOf = (v: number): number => Math.floor(v / CELL)
  const keyOf = (x: number, y: number, z: number): number => ((x + CELL_RANGE) * CELL_SPAN + (y + CELL_RANGE)) * CELL_SPAN + (z + CELL_RANGE)
  faces.forEach((face, index) => {
    const x0 = cellOf(face.box[0] - NEAR), y0 = cellOf(face.box[1] - NEAR), z0 = cellOf(face.box[2] - NEAR)
    const x1 = cellOf(face.box[3] + NEAR), y1 = cellOf(face.box[4] + NEAR), z1 = cellOf(face.box[5] + NEAR)
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > LARGE_CELLS) {
      large.push(index)
      isLarge[index] = 1
      return
    }
    firstCell.set([x0, y0, z0], index * 3)
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const key = keyOf(x, y, z)
      const list = cells.get(key)
      if (list) list.push(index)
      else cells.set(key, [index])
    }
  })
  const pairs: number[] = []
  // the faces' normals, bounds and sides in flat arrays: a crowded cell of a lot tests millions of pairs, and most fail on the normals
  const normal = new Float64Array(faces.length * 3)
  const bounds = new Float64Array(faces.length * 6)
  const twoSided = new Uint8Array(faces.length)
  faces.forEach((face, index) => {
    normal.set(face.n, index * 3)
    bounds.set(face.box, index * 6)
    twoSided[index] = batches[face.batch]!.doubleSided ? 1 : 0
  })
  /** Whether faces `ia` < `ib`, met in `cell`, are a pair: facesNear(a, b, NEAR, NEAR_PARALLEL) over the flat arrays, and met first in this cell. */
  const isPair = (cell: number, ia: number, ib: number): boolean => {
    const an = ia * 3, ab = ia * 6, bn = ib * 3, bb = ib * 6
    const facing = normal[an]! * normal[bn]! + normal[an + 1]! * normal[bn + 1]! + normal[an + 2]! * normal[bn + 2]!
    if (Math.abs(facing) < NEAR_PARALLEL) return false
    if (facing < 0 && !twoSided[ia] && !twoSided[ib]) return false
    if (bounds[ab]! > bounds[bb + 3]! + NEAR || bounds[bb]! > bounds[ab + 3]! + NEAR) return false
    if (bounds[ab + 1]! > bounds[bb + 4]! + NEAR || bounds[bb + 1]! > bounds[ab + 4]! + NEAR) return false
    if (bounds[ab + 2]! > bounds[bb + 5]! + NEAR || bounds[bb + 2]! > bounds[ab + 5]! + NEAR) return false
    // a pair met in several cells counts in the cell of its common box corner only
    return cell === keyOf(cellOf(Math.max(bounds[ab]!, bounds[bb]!) - NEAR), cellOf(Math.max(bounds[ab + 1]!, bounds[bb + 1]!) - NEAR), cellOf(Math.max(bounds[ab + 2]!, bounds[bb + 2]!) - NEAR))
  }
  for (const [cell, list] of cells) {
    if (list.length <= GROUPED_CELL) {
      for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) if (isPair(cell, list[x]!, list[y]!)) pairs.push(list[x]!, list[y]!)
      continue
    }
    // a crowded cell: a pair counts here only when, along each axis, one of its faces starts in this cell (the cell of their common box corner), so the faces are told apart by the
    // axes they start in (a bit each) and only the groups whose bits together make all three are tried against each other; the pairs found come back in the order of the plain
    // double loop (by the lower face, then the higher)
    const cx = Math.floor(cell / (CELL_SPAN * CELL_SPAN)) - CELL_RANGE, cy = Math.floor(cell / CELL_SPAN) % CELL_SPAN - CELL_RANGE, cz = cell % CELL_SPAN - CELL_RANGE
    const groups: number[][] = [[], [], [], [], [], [], [], []]
    for (const face of list) groups[(firstCell[face * 3] === cx ? 1 : 0) | (firstCell[face * 3 + 1] === cy ? 2 : 0) | (firstCell[face * 3 + 2] === cz ? 4 : 0)]!.push(face)
    const found: number[] = []
    for (let m1 = 0; m1 < 8; m1++) {
      for (let m2 = m1; m2 < 8; m2++) {
        if ((m1 | m2) !== 7) continue
        const first = groups[m1]!, second = groups[m2]!
        for (let x = 0; x < first.length; x++) {
          const fa = first[x]!, an = fa * 3
          const nax = normal[an]!, nay = normal[an + 1]!, naz = normal[an + 2]!
          for (let y = m1 === m2 ? x + 1 : 0; y < second.length; y++) {
            const fb = second[y]!, bn = fb * 3
            // most pairs of a crowded cell fail on the normals: tested here, before the call
            if (Math.abs(nax * normal[bn]! + nay * normal[bn + 1]! + naz * normal[bn + 2]!) < NEAR_PARALLEL) continue
            const ia = fa < fb ? fa : fb, ib = fa < fb ? fb : fa
            if (isPair(cell, ia, ib)) found.push(ia * faces.length + ib)
          }
        }
      }
    }
    found.sort((a, b) => a - b)
    for (const code of found) pairs.push(Math.floor(code / faces.length), code % faces.length)
  }
  for (const ia of large) for (let ib = 0; ib < faces.length; ib++) if (ib !== ia && (!isLarge[ib] || ib > ia) && facesNear(batches, faces[ia]!, faces[ib]!, NEAR, NEAR_PARALLEL)) pairs.push(ia, ib)
  return pairs
}

/** Pushes apart the faces of `batches` that would z-fight (in place). Returns the pairs still fighting after the last round. */
export function separateFaces(batches: readonly FaceBatch[]): number {
  // a push moves every welded corner of an island together, so the islands hold for all rounds
  const islands = islandsOf(batches)
  const faces = facesOf(batches, islands)
  const near = nearPairsOf(batches, faces)
  SEPARATE_WORK.pairs += near.length / 2
  // after a push only the faces of a pair that moved are read again, and only their pairs tested again: a pair whose faces stayed keeps its gap (a lot has ~100k faces,
  // ~100k pairs and a few that move each round)
  const paired = [...new Set(near)].sort((a, b) => a - b)
  const faceMoved = new Uint8Array(faces.length)
  const vertexMoved = batches.map((batch) => new Uint8Array(batch.positions.length / 3))
  /** The gap of each pair at its last test, NaN when the pair did not fight. */
  const pairGap = new Float64Array(near.length / 2)
  const moved = new Map<number, Push>()
  let left = 0
  for (let round = 0; round < ROUNDS; round++) {
    if (round > 0) {
      for (const index of paired) {
        const face = faces[index]!
        const batch = batches[face.batch]!, flags = vertexMoved[face.batch]!
        faceMoved[index] = flags[batch.indices[face.tri]!]! | flags[batch.indices[face.tri + 1]!]! | flags[batch.indices[face.tri + 2]!]!
        if (faceMoved[index]) measure(batches, face)
      }
      for (const flags of vertexMoved) flags.fill(0)
    }
    const fights: [Face, Face, number][] = []
    for (let i = 0; i < near.length; i += 2) {
      const a = faces[near[i]!]!, b = faces[near[i + 1]!]!
      if (round === 0 || faceMoved[near[i]!] || faceMoved[near[i + 1]!]) {
        SEPARATE_WORK.gapTests++
        const gap = facesNear(batches, a, b, FACE_GAP) ? gapOf(batches, a, b) : null
        pairGap[i / 2] = gap !== null && gap < FACE_GAP ? gap : NaN
      }
      const gap = pairGap[i / 2]!
      if (!Number.isNaN(gap)) fights.push([a, b, gap])
    }
    left = fights.length
    if (left === 0) return 0
    // each island moves once a round, by the least push that parts it from every face it fights, the later island of a pair giving way; two
    // faces of one island (a tube folding on itself, a card drawn on both sides) part by moving only the later face's corners
    const islandPush = new Map<number, Push>()
    const cornerPush = batches.map(() => new Map<number, Push>())
    for (const [a, b, gap] of fights) {
      const same = a.island === b.island
      const [mover, still] = same ? (a.batch * 1e9 + a.tri > b.batch * 1e9 + b.tri ? [a, b] : [b, a]) : a.island > b.island ? [a, b] : [b, a]
      const batch = batches[mover.batch]!
      const corners = [0, 1, 2].map((k) => vertexOf(batch, batch.indices[mover.tri + k]!))
      const c = [0, 1, 2].map((k) => (corners[0]![k]! + corners[1]![k]! + corners[2]![k]!) / 3)
      const above = still.n[0] * c[0]! + still.n[1] * c[1]! + still.n[2] * c[2]! - still.offset >= 0 ? 1 : -1
      // an island crossing faces of several sides keeps going the way it already went, or it would swing between them round after round
      const went = same ? undefined : moved.get(mover.island)
      const lean = went ? went[0] * still.n[0] + went[1] * still.n[1] + went[2] * still.n[2] : 0
      const side = Math.abs(lean) > 1e-9 ? Math.sign(lean) : above
      const along: Push = [still.n[0] * side, still.n[1] * side, still.n[2] * side]
      const by = FACE_GAP * 1.05 + (side === above ? -gap : gap)
      if (!same) pushAlong(islandPush, mover.island, along, by)
      else {
        // corners the two faces share stay: moving them would carry the still face along
        const held = mover.batch === still.batch ? [0, 1, 2].map((k) => batch.indices[still.tri + k]!) : []
        for (let k = 0; k < 3; k++) {
          const corner = batch.indices[mover.tri + k]!
          if (!held.includes(corner)) pushAlong(cornerPush[mover.batch]!, corner, along, by)
        }
      }
    }
    for (const [island, push] of islandPush) {
      const went = moved.get(island) ?? [0, 0, 0]
      moved.set(island, [went[0] + push[0], went[1] + push[1], went[2] + push[2]])
    }
    batches.forEach((batch, b) => {
      const island = islands[b]!
      for (let v = 0; v < island.length; v++) {
        const push = cornerPush[b]!.get(v) ?? islandPush.get(island[v]!)
        if (!push) continue
        vertexMoved[b]![v] = 1
        batch.positions[v * 3] = batch.positions[v * 3]! + push[0]
        batch.positions[v * 3 + 1] = batch.positions[v * 3 + 1]! + push[1]
        batch.positions[v * 3 + 2] = batch.positions[v * 3 + 2]! + push[2]
      }
    })
  }
  return left
}
