import type { Vec3 } from '@adatechnology/game-destruction'

import { createRng } from './math'

type Face = Vec3[]

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2])
  return [a[0] / l, a[1] / l, a[2] / l]
}
const axis = (k: number, s = 1): Vec3 => [k === 0 ? s : 0, k === 1 ? s : 0, k === 2 ? s : 0]

/** The six faces of the box of half sides `e` round the origin, each wound anticlockwise seen from outside. */
const boxFaces = (e: Vec3): Face[] => {
  const faces: Face[] = []
  for (const k of [0, 1, 2]) {
    const [a, b] = [(k + 1) % 3, (k + 2) % 3]
    for (const s of [1, -1]) {
      const at = (i: number, j: number): Vec3 => {
        const p: Vec3 = [0, 0, 0]
        p[k] = s * e[k]!
        p[a] = i * e[a]!
        p[b] = j * e[b]!
        return p
      }
      const face = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)]
      faces.push(s > 0 ? face : face.reverse())
    }
  }
  return faces
}

/** The convex solid of `faces` cut by the plane `n·x = d`, keeping `n·x <= d`: each face clipped, and the cut closed by a face on the plane. */
const clip = (faces: readonly Face[], n: Vec3, d: number): Face[] => {
  const eps = 1e-9
  const out: Face[] = []
  const cut: Vec3[] = []
  for (const face of faces) {
    const kept: Vec3[] = []
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length]!
      const da = dot(n, a) - d
      const db = dot(n, b) - d
      if (da <= eps) kept.push(a)
      if (Math.abs(da) <= eps) cut.push(a)
      if ((da < -eps && db > eps) || (da > eps && db < -eps)) {
        const t = da / (da - db)
        const p: Vec3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
        kept.push(p)
        cut.push(p)
      }
    })
    if (kept.length >= 3) out.push(kept)
  }
  const ring: Vec3[] = []
  for (const p of cut) if (!ring.some((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-9)) ring.push(p)
  if (ring.length >= 3) {
    const mid: Vec3 = [0, 0, 0]
    for (const p of ring) for (const k of [0, 1, 2]) mid[k] = mid[k]! + p[k]! / ring.length
    const u = unit(sub(ring[0]!, mid))
    const v = cross(n, u)
    // anticlockwise round `n`, so the face looks out of the solid
    ring.sort((p, q) => Math.atan2(dot(sub(p, mid), v), dot(sub(p, mid), u)) - Math.atan2(dot(sub(q, mid), v), dot(sub(q, mid), u)))
    out.push(ring)
  }
  return out
}

const corners = (faces: readonly Face[]): Vec3[] => faces.flat()

/** Share of the tensile strength of concrete the mean bond stress of a bar is while the cracks form under a short load (fib Model Code 2010, table 7.6-2: τ_bms = 1.8·f_ctm). */
const BOND_OVER_TENSILE = 1.8

/**
 * Metres between the cracks across a bar of `radius` through a lump of `size` (`across` the two axes across the bar, `line` the bar in the lump's frame): the transfer
 * length l_s,max = c + φ/(4·1.8·ρ_s,ef) (fib Model Code 2010, 7.6.4.4, eq. 7.6-4), the least distance from a crack at which the bond builds the tension in the concrete
 * back up to its strength, so the nearest the next crack can open. A blast cracks the concrete wherever it can: as close as that.
 */
const crackSpacing = (size: Vec3, across: readonly [number, number], line: readonly [Vec3, Vec3], radius: number): number => {
  const middle: Vec3 = [(line[0][0] + line[1][0]) / 2, (line[0][1] + line[1][1]) / 2, (line[0][2] + line[1][2]) / 2]
  const cover = Math.max(0, Math.min(...across.map((i) => size[i]! / 2 - Math.abs(middle[i]!))) - radius)
  const ratio = (Math.PI * radius * radius) / Math.max(size[across[0]]! * size[across[1]]!, 1e-9)
  const transfer = cover + (2 * radius) / (4 * BOND_OVER_TENSILE * ratio)
  return Math.max(transfer, 1e-6)
}

/**
 * A lump of concrete broken out of a member that still grips its bar, as the faces of its solid in its own frame (metres, round its middle; the box `size` it fills is the
 * block, or the blocks in a row, the world says it is). Concrete breaks round its coarse aggregate (`grain`, the largest grain of the material, `MaterialDef.aggregate`), so no face of the lump is the cut face of a block:
 * - along its bar it is broken across where the concrete round a bar cracks across it: the cracks of a tie come between l_s,max and 2·l_s,max apart (fib Model Code 2010,
 *   7.6.4.4, eq. 7.6-4: l_s,max = k·c + ¼·(f_ctm/τ_bms)·φ/ρ_s,ef, k = 1, τ_bms = 1.8·f_ctm under a short load, table 7.6-2; s_r,max = 2·l_s,max), `c` the cover of the bar in
 *   the lump, `φ` its diameter and ρ_s,ef its section over the lump's; a blast cracks it as densely as it can, l_s,max apart (`crackSpacing`). The cracks stray from square to
 *   the bar by up to one grain over the width of the lump. A lump with no bar is one piece (a fragment of a brittle solid is, on average, a box with six faces: Domokos et al., PNAS 117, 2020);
 * - each face of the box is broken off along a crack through its deepest corner that strays from the face by up to one grain over its width (never deeper than half the
 *   lump), in a way of its own;
 * - each corner is knocked off up to one grain deep.
 * The cracks never cut into the bar where the lump grips it (`bar`, in the lump's frame, `radius` the bar's): over the lump's length but the grain at each end, the bar is
 * inside it. `seed` picks the cracks: the same block gives the same lump.
 */
export function lumpFaces(size: Vec3, bar: readonly [Vec3, Vec3] | undefined, radius: number, seed: number, grain: number): Face[] {
  const rnd = createRng(seed)
  const e: Vec3 = [size[0] / 2, size[1] / 2, size[2] / 2]
  // along the bar (the axis it runs most along), or the lump's longest axis
  const raw = bar ? sub(bar[1], bar[0]) : axis(size.indexOf(Math.max(...size)))
  const k = [0, 1, 2].reduce((best, i) => (Math.abs(raw[i]!) > Math.abs(raw[best]!) ? i : best), 0)
  const across = [0, 1, 2].filter((i) => i !== k) as [number, number]
  const width = (size[across[0]]! + size[across[1]]!) / 2
  const line = bar ?? ([axis(k, -e[k]!), axis(k, e[k]!)] as const)
  const pieces = bar ? Math.max(1, Math.round(size[k]! / crackSpacing(size, across, line, radius))) : 1
  const dir = unit(sub(line[1], line[0]))
  const onBar = (z: number): Vec3 => {
    const t = (z - line[0][k]!) / (line[1][k]! - line[0][k]!)
    return [line[0][0] + (line[1][0] - line[0][0]) * t, line[0][1] + (line[1][1] - line[0][1]) * t, line[0][2] + (line[1][2] - line[0][2]) * t]
  }
  // the stretch of bar the lump keeps round it: all its length but a grain at each end
  const core = Math.max(0, e[k]! - grain)
  // a crack across the bar at `z`, straying from square to it by up to a grain over the lump's width
  const crossCrack = (z: number): { n: Vec3; d: number } => {
    const turn = 2 * Math.PI * rnd()
    const t: Vec3 = [0, 0, 0]
    t[across[0]] = Math.cos(turn)
    t[across[1]] = Math.sin(turn)
    const span = Math.abs(t[across[0]]!) * size[across[0]]! + Math.abs(t[across[1]]!) * size[across[1]]!
    const slope = (rnd() * Math.min(grain, span)) / Math.max(span, 1e-6)
    const n = unit([axis(k)[0] + slope * t[0], axis(k)[1] + slope * t[1], axis(k)[2] + slope * t[2]])
    return { n, d: dot(n, onBar(z)) }
  }
  const cracks = Array.from({ length: pieces - 1 }, (_, j) => crossCrack(-e[k]! + ((j + 1) * size[k]!) / pieces))
  // a plane that does not cut into the bar over the stretch of it in [lo, hi] along it
  const clear = (n: Vec3, d: number, lo: number, hi: number): number => {
    const a = Math.max(lo, -core), b = Math.min(hi, core)
    const ends = a <= b ? [onBar(a), onBar(b)] : [onBar(Math.max(-core, Math.min(core, (lo + hi) / 2)))]
    const reach = radius * Math.sqrt(Math.max(0, 1 - dot(n, dir) ** 2))
    return Math.max(d, ...ends.map((p) => dot(n, p) + reach))
  }
  const out: Face[] = []
  for (let j = 0; j < pieces; j++) {
    let faces = boxFaces(e)
    const lo = -e[k]! + (j * size[k]!) / pieces
    const hi = -e[k]! + ((j + 1) * size[k]!) / pieces
    if (j > 0) faces = clip(faces, cracks[j - 1]!.n.map((x) => -x) as Vec3, -cracks[j - 1]!.d)
    if (j < pieces - 1) faces = clip(faces, cracks[j]!.n, cracks[j]!.d)
    // the faces of the box this piece shows: its sides, and the ends of the lump
    const sides: Vec3[] = [...across.flatMap((i) => [axis(i), axis(i, -1)]), ...(j === 0 ? [axis(k, -1)] : []), ...(j === pieces - 1 ? [axis(k)] : [])]
    for (const s of sides) {
      const pts = corners(faces)
      const top = Math.max(...pts.map((p) => dot(s, p)))
      const face = pts.filter((p) => dot(s, p) >= top - 1e-9)
      const depth = Math.max(...pts.map((p) => top - dot(s, p)))
      // a way across the face, and how far the crack strays over the face that way: up to a grain, and never past half the lump
      const normal = s.findIndex((x) => x !== 0)
      const turn = 2 * Math.PI * rnd()
      const tt: Vec3 = [0, 0, 0]
      tt[(normal + 1) % 3] = Math.cos(turn)
      tt[(normal + 2) % 3] = Math.sin(turn)
      const span = Math.max(...face.map((p) => dot(tt, p))) - Math.min(...face.map((p) => dot(tt, p)))
      const slope = (rnd() * Math.min(grain, depth / 2)) / Math.max(span, 1e-6)
      const n = unit([s[0] + slope * tt[0], s[1] + slope * tt[1], s[2] + slope * tt[2]])
      const d = Math.min(...face.map((p) => dot(n, p)))
      faces = clip(faces, n, clear(n, d, lo, hi))
    }
    // the corners knocked off, each up to a grain deep, along a crack that strays from square to the corner as a face's does (no two lumps share its plane, CLAUDE.md §13)
    for (const sx of [-1, 1])
      for (const sy of [-1, 1])
        for (const sz of [-1, 1]) {
          const c = unit([sx, sy, sz])
          const turn = 2 * Math.PI * rnd()
          const t = unit(cross(c, [Math.cos(turn), Math.sin(turn), 0.5]))
          const slope = (rnd() * grain) / Math.max(width, grain)
          const n = unit([c[0] + slope * t[0], c[1] + slope * t[1], c[2] + slope * t[2]])
          const pts = corners(faces)
          const top = Math.max(...pts.map((p) => dot(n, p)))
          faces = clip(faces, n, clear(n, top - rnd() * grain, lo, hi))
        }
    out.push(...faces)
  }
  return out
}

/** The faces of `lumpFaces` as triangles (a fan over each face), flat positions. */
export function lumpTriangles(faces: readonly Face[]): number[] {
  const out: number[] = []
  for (const f of faces)
    for (let i = 1; i + 1 < f.length; i++) out.push(...f[0]!, ...f[i]!, ...f[i + 1]!)
  return out
}
