import type * as THREE_NS from 'three'

import type { PlateBox, PlateColors, PlateFrame, PlateRect } from './plate-types'

/** One piece of a plate broken by fracture (`fracturePieces`): its outline on the face (a convex polygon, `u`, `v` pairs, anticlockwise) and, per edge, the piece across it (-1: the plate's own edge). */
export interface PlatePiece {
  readonly seed: readonly [number, number]
  readonly outline: readonly (readonly [number, number])[]
  readonly across: readonly number[]
}

/** Metres a crack opens between two pieces that stay on the plate (`crackAround`): a hair, enough to show the broken material and the dark behind it. */
const CRACK_GAP = 0.0012
/** How far (shares of the pieces' spacing) the cracks of a blow run out from where it took the plate. */
const CRACK_REACH = 3.5
/** How closely an edge between two pieces must point away from the blow to crack (the cosine of the angle): cracks run out from the hole, they do not ring it. */
const CRACK_RADIAL = 0.6
const NO_CRACKS: ReadonlySet<string> = new Set()

/** A plate broken into pieces: which came out, and which edges between pieces left on it cracked open. */
export interface FracturedLayout {
  readonly frame: PlateFrame
  readonly pieces: readonly PlatePiece[]
  readonly gone: ReadonlySet<number>
  readonly cracked?: ReadonlySet<string>
}

/** The name of the edge two pieces share, the same from either side. */
export const edgeKey = (a: number, b: number): string => (a < b ? `${a}:${b}` : `${b}:${a}`)

/**
 * The cracks a blow that took a plate at (`u`, `v`) leaves on what stays: the edges between two pieces still on it, within `CRACK_REACH` pieces of the blow, that run out
 * from it (`CRACK_RADIAL`), so the tile shows lines running out of the hole and holds on (`spacing`: the pieces' spacing).
 */
export const crackAround = (pieces: readonly PlatePiece[], gone: ReadonlySet<number>, blow: { readonly u: number; readonly v: number; readonly spacing: number }): string[] => {
  const out: string[] = []
  const reach = CRACK_REACH * blow.spacing
  pieces.forEach((piece, i) => {
    if (gone.has(i)) return
    piece.outline.forEach((q, k) => {
      const j = piece.across[k]!
      if (j < i || gone.has(j)) return
      const r = piece.outline[(k + 1) % piece.outline.length]!
      const mu = (q[0] + r[0]) / 2 - blow.u, mv = (q[1] + r[1]) / 2 - blow.v
      const far = Math.hypot(mu, mv), long = Math.hypot(r[0] - q[0], r[1] - q[1])
      if (far > reach || far < 1e-9 || long < 1e-9) return
      if (Math.abs(((r[0] - q[0]) * mu + (r[1] - q[1]) * mv) / (far * long)) >= CRACK_RADIAL) out.push(edgeKey(i, j))
    })
  })
  return out
}

/** A convex outline with each edge `k` moved in by `inset[k]` metres (anticlockwise outline: in is to the left of each edge): its corners where the moved edges meet. */
export const insetOutline = (outline: readonly (readonly [number, number])[], inset: readonly number[]): [number, number][] => {
  if (inset.every((d) => d === 0)) return outline.map(([a, b]) => [a, b])
  const n = outline.length
  const line = (k: number): { p: [number, number]; d: [number, number] } => {
    const a = outline[k]!, b = outline[(k + 1) % n]!
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1
    return { p: [a[0] - (dy / len) * inset[k]!, a[1] + (dx / len) * inset[k]!], d: [dx / len, dy / len] }
  }
  return outline.map((corner, k) => {
    const l1 = line((k + n - 1) % n), l2 = line(k)
    const cross = l1.d[0] * l2.d[1] - l1.d[1] * l2.d[0]
    if (Math.abs(cross) < 1e-9) return l2.p
    const t = ((l2.p[0] - l1.p[0]) * l2.d[1] - (l2.p[1] - l1.p[1]) * l2.d[0]) / cross
    return [l1.p[0] + l1.d[0] * t, l1.p[1] + l1.d[1] * t]
  })
}

/** A small deterministic random stream (mulberry32): the same plate breaks into the same pieces every time. */
const stream = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The part of a convex polygon on the near side of the bisector between `a` and `b` (the side of `a`); the edge the cut makes is tagged `tag`. */
const clipToward = (poly: { p: [number, number][]; t: number[] }, a: readonly number[], b: readonly number[], tag: number): { p: [number, number][]; t: number[] } => {
  const nx = b[0]! - a[0]!, ny = b[1]! - a[1]!
  const c = (nx * (a[0]! + b[0]!) + ny * (a[1]! + b[1]!)) / 2
  const side = (q: readonly number[]): number => nx * q[0]! + ny * q[1]! - c
  const p: [number, number][] = [], t: number[] = []
  const n = poly.p.length
  for (let i = 0; i < n; i++) {
    const q = poly.p[i]!, r = poly.p[(i + 1) % n]!
    const sq = side(q), sr = side(r)
    if (sq <= 0) {
      p.push(q)
      t.push(poly.t[i]!)
    }
    if ((sq <= 0) !== (sr <= 0)) {
      const k = sq / (sq - sr)
      p.push([q[0] + (r[0] - q[0]) * k, q[1] + (r[1] - q[1]) * k])
      // the edge from the crossing on: the cut when leaving the kept side, the old edge when coming back into it
      t.push(sq <= 0 ? tag : poly.t[i]!)
    }
  }
  return { p, t }
}

/**
 * The pieces a brittle plate (a ceramic tile, a paving slab) breaks into: the face (`u0`..`u1`, `v0`..`v1`) split around seeds a jittered `spacing` apart (Voronoi cells),
 * so its broken edges run every way, as the cracks of a tile do, not along a grid. The same `seed` gives the same pieces.
 */
export const fracturePieces = (face: PlateRect, spacing: number, seed: number): PlatePiece[] => {
  const random = stream(seed)
  const cols = Math.max(1, Math.round((face.u1 - face.u0) / spacing)), rows = Math.max(1, Math.round((face.v1 - face.v0) / spacing))
  const du = (face.u1 - face.u0) / cols, dv = (face.v1 - face.v0) / rows
  const seeds: [number, number][] = []
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) seeds.push([face.u0 + (i + 0.15 + 0.7 * random()) * du, face.v0 + (j + 0.15 + 0.7 * random()) * dv])
  const reach = 3 * Math.max(du, dv)
  return seeds.map((a, i) => {
    let poly = { p: [[face.u0, face.v0], [face.u1, face.v0], [face.u1, face.v1], [face.u0, face.v1]] as [number, number][], t: [-1, -1, -1, -1] }
    seeds.forEach((b, k) => {
      if (k !== i && Math.abs(b[0] - a[0]) < reach && Math.abs(b[1] - a[1]) < reach) poly = clipToward(poly, a, b, k)
    })
    return { seed: a, outline: poly.p, across: poly.t }
  })
}

/** The pieces a chip took (`rect` on the face): those whose seed lies in it, or the one nearest its middle when none does. */
export const piecesIn = (pieces: readonly PlatePiece[], rect: PlateRect): number[] => {
  const inside = pieces.flatMap((piece, i) => (piece.seed[0] >= rect.u0 && piece.seed[0] <= rect.u1 && piece.seed[1] >= rect.v0 && piece.seed[1] <= rect.v1 ? [i] : []))
  if (inside.length > 0) return inside
  const mu = (rect.u0 + rect.u1) / 2, mv = (rect.v0 + rect.v1) / 2
  let best = 0
  pieces.forEach((piece, i) => {
    if (Math.hypot(piece.seed[0] - mu, piece.seed[1] - mv) < Math.hypot(pieces[best]!.seed[0] - mu, pieces[best]!.seed[1] - mv)) best = i
  })
  return [best]
}

/**
 * The geometry of a plate broken into `pieces`, the `gone` ones out: each piece left is a prism of its outline through the plate's thickness. Its faces on the plate's own
 * faces and edges keep the colours drawn there; its sides along a piece that came out show the broken material (`colors.inside`); the sides two pieces share are not drawn.
 */
export const fracturedGeometry = (THREE: typeof THREE_NS, box: PlateBox, layout: FracturedLayout, colors: PlateColors): THREE_NS.BufferGeometry => {
  const { frame, pieces, gone } = layout
  const cracked = layout.cracked ?? NO_CRACKS
  const { thin, u, v } = frame
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], tints: number[] = [], index: number[] = []
  const span = [0, 1, 2].map((k) => Math.max(1e-9, box.max[k]! - box.min[k]!))
  const at = (pu: number, pv: number, t: number): number[] => {
    const p = [0, 0, 0]
    p[u] = pu
    p[v] = pv
    p[thin] = t
    return p
  }
  const vertex = (p: readonly number[], n: readonly number[], color: readonly number[]): void => {
    positions.push(p[0]!, p[1]!, p[2]!)
    normals.push(n[0]!, n[1]!, n[2]!)
    uvs.push((p[(thin + 1) % 3]! - box.min[(thin + 1) % 3]!) / span[(thin + 1) % 3]!, (p[(thin + 2) % 3]! - box.min[(thin + 2) % 3]!) / span[(thin + 2) % 3]!)
    tints.push(color[0]!, color[1]!, color[2]!)
  }
  /** A flat polygon facing `n`: a fan, wound so that its triangles face `n`. */
  const polygon = (points: readonly (readonly number[])[], n: readonly number[], color: readonly number[]): void => {
    const base = positions.length / 3
    for (const p of points) vertex(p, n, color)
    for (let i = 1; i + 1 < points.length; i++) {
      const a = points[0]!, b = points[i]!, c = points[i + 1]!
      const e1 = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], e2 = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!]
      const facing = (e1[1]! * e2[2]! - e1[2]! * e2[1]!) * n[0]! + (e1[2]! * e2[0]! - e1[0]! * e2[2]!) * n[1]! + (e1[0]! * e2[1]! - e1[1]! * e2[0]!) * n[2]!
      if (facing >= 0) index.push(base, base + i, base + i + 1)
      else index.push(base, base + i + 1, base + i)
    }
  }
  const unit = (axis: number, sign: number): number[] => [axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0]
  pieces.forEach((piece, i) => {
    if (gone.has(i)) return
    if (piece.outline.length < 3) return
    // a crack between two pieces still on the plate opens a hair: each side of it stands back half of `CRACK_GAP`
    const isCracked = (k: number): boolean => piece.across[k]! >= 0 && cracked.has(edgeKey(i, piece.across[k]!))
    const o = insetOutline(piece.outline, piece.outline.map((_, k) => (isCracked(k) ? CRACK_GAP / 2 : 0)))
    polygon(o.map(([pu, pv]) => at(pu, pv, box.max[thin])), unit(thin, 1), colors.face(thin, 1))
    polygon(o.map(([pu, pv]) => at(pu, pv, box.min[thin])), unit(thin, -1), colors.face(thin, -1))
    const cu = o.reduce((sum, q) => sum + q[0], 0) / o.length, cv = o.reduce((sum, q) => sum + q[1], 0) / o.length
    o.forEach((q, k) => {
      const across = piece.across[k]!
      // the side two pieces still share is inside the plate: not drawn, unless a crack opened it
      if (across >= 0 && !gone.has(across) && !isCracked(k)) return
      const r = o[(k + 1) % o.length]!
      let nu = r[1] - q[1], nv = -(r[0] - q[0])
      if (nu * ((q[0] + r[0]) / 2 - cu) + nv * ((q[1] + r[1]) / 2 - cv) < 0) [nu, nv] = [-nu, -nv]
      const len = Math.hypot(nu, nv) || 1
      const n = at(nu / len, nv / len, 0)
      // on the plate's own edge the colour drawn there (its edge faces lie along u or v); along a piece that came out, the broken material
      const color = across < 0 ? colors.face(Math.abs(nu) > Math.abs(nv) ? u : v, (Math.abs(nu) > Math.abs(nv) ? nu : nv) > 0 ? 1 : -1) : colors.inside
      polygon([at(q[0], q[1], box.min[thin]), at(r[0], r[1], box.min[thin]), at(r[0], r[1], box.max[thin]), at(q[0], q[1], box.max[thin])], n, color)
    })
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3))
  g.setIndex(index)
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

