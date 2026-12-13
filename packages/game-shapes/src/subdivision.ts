/**
 * Catmull-Clark subdivision of a quad mesh, as linear stencils. Pure geometry: no renderer, no allocation per vertex beyond typed arrays, the same input gives the same bytes.
 *
 * A level is a fixed linear map from the old vertices to the new ones: the stencil depends on the connectivity only, so a builder computes it once per topology (or, better, at build time,
 * see `packStencil`) and then subdivides any cage of that topology with a sparse product (`applyStencil`), one level after the other.
 * Rules (Catmull and Clark 1978; boundary as in DeRose, Kass and Truong 1998, a cubic B-spline along the border):
 * - face point: the average of the face's corners;
 * - interior edge point: the average of its two ends and the two face points beside it; a border edge point is the edge's middle;
 * - interior vertex point, valence n: (Q + 2R + (n - 3) V) / n, Q the average of the face points around it, R of the middles of its edges;
 * - border vertex point: (E1 + 6 V + E2) / 8 over its two border neighbours.
 * New vertices: the old ones first (vertex points keep their index), then one per edge, then one per face. Each face splits into four quads with its winding.
 */
export type Stencil = {
  /** Number of new vertices (rows). */
  readonly count: number
  /** Row r spans sources/weights [offsets[r], offsets[r + 1]). */
  readonly offsets: Uint32Array
  readonly sources: Uint32Array
  readonly weights: Float64Array
}

export type CatmullClarkStep = {
  /** The new level's quads, four vertex indices each. */
  readonly quads: Uint32Array
  readonly count: number
  readonly stencil: Stencil
  /** The new vertex on the edge between old vertices a and b. */
  readonly edgePoint: (a: number, b: number) => number
  /** The new vertex at the middle of old face f. */
  readonly facePoint: (face: number) => number
  /** The old face that has the directed edge a -> b. */
  readonly faceOf: (a: number, b: number) => number
}

/**
 * One level of Catmull-Clark over `quads` (four indices per face) on `count` vertices. Every edge must be in one face (border) or two with opposite directions.
 * Typed arrays and a dense accumulator, no maps (the map-based version took 9 to 10 ms a level on its first, cold call).
 */
export const catmullClarkStep = (quads: ArrayLike<number>, count: number): CatmullClarkStep => {
  const faces = quads.length / 4
  const halves = faces * 4
  // outgoing half-edges per vertex: corner i of face f is the half-edge a -> b
  const outStart = new Int32Array(count + 1)
  for (let h = 0; h < halves; h++) outStart[quads[h]! + 1]!++
  for (let v = 0; v < count; v++) outStart[v + 1] = outStart[v + 1]! + outStart[v]!
  const outTo = new Int32Array(halves)
  const outHalf = new Int32Array(halves)
  const fill = outStart.slice(0, count)
  for (let h = 0; h < halves; h++) {
    const a = quads[h]!
    const f = (h / 4) | 0
    const b = quads[f * 4 + ((h % 4) + 1) % 4]!
    const at = fill[a]!++
    outTo[at] = b
    outHalf[at] = h
  }
  const halfFrom = (a: number, b: number): number => {
    for (let i = outStart[a]!; i < outStart[a + 1]!; i++) if (outTo[i] === b) return outHalf[i]!
    return -1
  }
  const headOf = (h: number): number => quads[((h / 4) | 0) * 4 + ((h % 4) + 1) % 4]!
  // undirected edges: one id per half-edge pair
  const edgeOfHalf = new Int32Array(halves).fill(-1)
  const ends: number[] = []
  const sides: number[] = []
  for (let h = 0; h < halves; h++) {
    if (edgeOfHalf[h] !== -1) continue
    const a = quads[h]!
    const b = headOf(h)
    const twin = halfFrom(b, a)
    if (twin >= 0 && halfFrom(a, b) !== h) throw new RangeError(`edge ${a} -> ${b} is in two faces with the same direction`)
    const e = ends.length / 2
    edgeOfHalf[h] = e
    ends.push(a, b)
    sides.push((h / 4) | 0, twin >= 0 ? (twin / 4) | 0 : -1)
    if (twin >= 0) edgeOfHalf[twin] = e
  }
  const edges = ends.length / 2
  const facePoint = (f: number): number => count + edges + f
  const edgePoint = (a: number, b: number): number => {
    let h = halfFrom(a, b)
    if (h < 0) h = halfFrom(b, a)
    if (h < 0) throw new RangeError(`no edge ${a} - ${b}`)
    return count + edgeOfHalf[h]!
  }
  const faceOf = (a: number, b: number): number => {
    const h = halfFrom(a, b)
    if (h < 0) throw new RangeError(`no face with the edge ${a} -> ${b}`)
    return (h / 4) | 0
  }
  // edges around each vertex (outgoing half-edges, plus the incoming border half-edges)
  const around: number[][] = Array.from({ length: count }, () => [])
  for (let e = 0; e < edges; e++) {
    around[ends[e * 2]!]!.push(e)
    around[ends[e * 2 + 1]!]!.push(e)
  }
  const acc = new Float64Array(count)
  const touched: number[] = []
  const offsets = new Uint32Array(count + edges + faces + 1)
  const sources: number[] = []
  const weights: number[] = []
  const add = (v: number, w: number): void => {
    if (acc[v] === 0) touched.push(v)
    acc[v] = acc[v]! + w
  }
  const addFace = (f: number, w: number): void => {
    for (let i = 0; i < 4; i++) add(quads[f * 4 + i]!, w / 4)
  }
  let row = 0
  const flush = (): void => {
    for (const v of touched) {
      sources.push(v)
      weights.push(acc[v]!)
      acc[v] = 0
    }
    touched.length = 0
    offsets[++row] = sources.length
  }
  for (let v = 0; v < count; v++) {
    const es = around[v]!
    let borders = 0
    for (const e of es) if (sides[e * 2 + 1] === -1) borders++
    if (es.length === 0) add(v, 1)
    else if (borders > 0) {
      if (borders !== 2) throw new RangeError(`border vertex ${v} has ${borders} border edges`)
      add(v, 6 / 8)
      for (const e of es) if (sides[e * 2 + 1] === -1) add(ends[e * 2] === v ? ends[e * 2 + 1]! : ends[e * 2]!, 1 / 8)
    } else {
      const n = es.length
      for (let i = outStart[v]!; i < outStart[v + 1]!; i++) addFace((outHalf[i]! / 4) | 0, 1 / (n * n))
      for (const e of es) {
        add(ends[e * 2]!, 1 / (n * n))
        add(ends[e * 2 + 1]!, 1 / (n * n))
      }
      add(v, (n - 3) / n)
    }
    flush()
  }
  for (let e = 0; e < edges; e++) {
    if (sides[e * 2 + 1] === -1) {
      add(ends[e * 2]!, 1 / 2)
      add(ends[e * 2 + 1]!, 1 / 2)
    } else {
      add(ends[e * 2]!, 1 / 4)
      add(ends[e * 2 + 1]!, 1 / 4)
      addFace(sides[e * 2]!, 1 / 4)
      addFace(sides[e * 2 + 1]!, 1 / 4)
    }
    flush()
  }
  for (let f = 0; f < faces; f++) {
    addFace(f, 1)
    flush()
  }
  const next = new Uint32Array(faces * 16)
  for (let f = 0; f < faces; f++) {
    for (let i = 0; i < 4; i++) {
      const v = quads[f * 4 + i]!
      const after = quads[f * 4 + ((i + 1) % 4)]!
      const before = quads[f * 4 + ((i + 3) % 4)]!
      next[f * 16 + i * 4] = v
      next[f * 16 + i * 4 + 1] = edgePoint(v, after)
      next[f * 16 + i * 4 + 2] = facePoint(f)
      next[f * 16 + i * 4 + 3] = edgePoint(before, v)
    }
  }
  const stencil: Stencil = { count: count + edges + faces, offsets, sources: Uint32Array.from(sources), weights: Float64Array.from(weights) }
  return { quads: next, count: stencil.count, stencil, edgePoint, facePoint, faceOf }
}

/** The new positions (x, y, z per vertex) from the old ones. */
export const applyStencil = (stencil: Stencil, positions: ArrayLike<number>, out: Float64Array = new Float64Array(stencil.count * 3)): Float64Array => {
  for (let r = 0; r < stencil.count; r++) {
    let x = 0
    let y = 0
    let z = 0
    for (let i = stencil.offsets[r]!; i < stencil.offsets[r + 1]!; i++) {
      const s = stencil.sources[i]! * 3
      const w = stencil.weights[i]!
      x += w * positions[s]!
      y += w * positions[s + 1]!
      z += w * positions[s + 2]!
    }
    out[r * 3] = x
    out[r * 3 + 1] = y
    out[r * 3 + 2] = z
  }
  return out
}

/**
 * A structured grid of vertex indices (rows x columns, the columns periodic) after one step: 2R - 1 rows by 2C columns. The cell between rows r, r + 1 and columns c, c + 1 must be
 * the face with the directed edge grid[r][c] -> grid[r + 1][c] (rows going down, columns turning the way the faces wind).
 */
export const refineGrid = (grid: readonly (readonly number[])[], step: CatmullClarkStep): number[][] => {
  const out: number[][] = []
  const columns = grid[0]!.length
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r]!
    const even: number[] = []
    for (let c = 0; c < columns; c++) even.push(row[c]!, step.edgePoint(row[c]!, row[(c + 1) % columns]!))
    out.push(even)
    if (r === grid.length - 1) break
    const below = grid[r + 1]!
    const odd: number[] = []
    for (let c = 0; c < columns; c++) odd.push(step.edgePoint(row[c]!, below[c]!), step.facePoint(step.faceOf(row[c]!, below[c]!)))
    out.push(odd)
  }
  return out
}

/**
 * A stencil as plain data (base64 of little-endian typed arrays), small enough to live in a source file: the length of each row (a byte), the sources (16 bits), and the weights as a
 * table of the distinct values (64-bit floats) with one byte per entry saying which. A Catmull-Clark stencil has a few dozen distinct weights (1/4, 1/16, 1/n^2, (n - 3) / n ...).
 */
export type PackedStencil = {
  readonly count: number
  readonly lengths: string
  readonly sources: string
  readonly table: string
  readonly picks: string
}

const toBase64 = (bytes: Uint8Array): string => {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}
const fromBase64 = (text: string): ArrayBuffer => {
  const raw = atob(text)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes.buffer
}
const bytesOf = (a: Uint8Array | Uint16Array | Float64Array): Uint8Array => new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
const littleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1

/** The stencil as data, for a build step to store. Throws if a row has more than 255 sources, a source is past 65535 or there are more than 256 distinct weights (none of Catmull-Clark's does at the sizes a body uses). */
export const packStencil = (stencil: Stencil): PackedStencil => {
  if (!littleEndian) throw new RangeError('packStencil needs a little-endian machine')
  const lengths = new Uint8Array(stencil.count)
  for (let r = 0; r < stencil.count; r++) {
    const length = stencil.offsets[r + 1]! - stencil.offsets[r]!
    if (length > 255) throw new RangeError(`row ${r} has ${length} sources: the most a packed stencil keeps is 255`)
    lengths[r] = length
  }
  const sources = Uint16Array.from(stencil.sources, (v) => {
    if (v > 0xffff) throw new RangeError(`source ${v} does not fit in 16 bits`)
    return v
  })
  const known = new Map<number, number>()
  const picks = new Uint8Array(stencil.weights.length)
  stencil.weights.forEach((w, i) => {
    let k = known.get(w)
    if (k === undefined) {
      k = known.size
      if (k > 255) throw new RangeError('a packed stencil keeps at most 256 distinct weights')
      known.set(w, k)
    }
    picks[i] = k
  })
  return { count: stencil.count, lengths: toBase64(lengths), sources: toBase64(bytesOf(sources)), table: toBase64(bytesOf(Float64Array.from(known.keys()))), picks: toBase64(picks) }
}

/** The stencil of `packStencil`, bit for bit. */
export const unpackStencil = (packed: PackedStencil): Stencil => {
  if (!littleEndian) throw new RangeError('unpackStencil needs a little-endian machine')
  const lengths = new Uint8Array(fromBase64(packed.lengths))
  const offsets = new Uint32Array(packed.count + 1)
  for (let r = 0; r < packed.count; r++) offsets[r + 1] = offsets[r]! + lengths[r]!
  const table = new Float64Array(fromBase64(packed.table))
  return { count: packed.count, offsets, sources: Uint32Array.from(new Uint16Array(fromBase64(packed.sources))), weights: Float64Array.from(new Uint8Array(fromBase64(packed.picks)), (k) => table[k]!) }
}
