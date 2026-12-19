import type { LumpCast } from '@adatechnology/game-contracts'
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
 * Share of the cover round a bar out to which the radial cracks from the bar grow stably: e = 0.486·c_y, c_y = c + φ/2 the cover measured from the bar's axis (Tepfers
 * 1979, partly cracked elastic stage: the splitting resistance peaks there, and past it the crack runs to the surface). The front of those cracks is anywhere between the
 * bar and that ring when a blast, faster than they grow, breaks the cover off: the splitting crack starts from it.
 */
const GRIP_RING = 0.486

/** Metres the chords a round face is drawn with keep off the round, at most (0.1 mm: under the grain of any concrete, and far under the drawing gap of the world). */
const ROUND_SAG = 1e-4

/**
 * A lump of concrete broken out of a member that still grips its bar, as the faces of its solid in its own frame (metres, round its middle). The box `size` it fills is the
 * block, or the blocks in a row, the world says it is: it only bounds the lump, it is not a face of it. The lump is bounded by three kinds of surface, as the concrete round a
 * bar breaks (`grain`, the largest grain of the material's aggregate, `MaterialDef.aggregate`, is how far a crack strays round it):
 * - the member's own faces where the lump lies on them (`cast`): a plane face where it lies on a side of a pillar or a wall, and the round faces of a hollow member it lies
 *   across (a spun pole: its outer and inner faces, round its axis, drawn as chords no more than `ROUND_SAG` off the round, the inner one by the planes touching it);
 * - cracks across the bar where the concrete round it cracks across it: the cracks of a tie come between l_s,max and 2·l_s,max apart (fib Model Code 2010, 7.6.4.4, eq. 7.6-4:
 *   l_s,max = k·c + ¼·(f_ctm/τ_bms)·φ/ρ_s,ef, k = 1, τ_bms = 1.8·f_ctm under a short load, table 7.6-2), `c` the cover of the bar in the lump, `φ` its diameter and ρ_s,ef its
 *   section over the lump's; a blast cracks it as densely as it can, l_s,max apart (`crackSpacing`), and the ends of the lump are such cracks too. Each strays from square to
 *   the bar by up to one grain over the lump's width;
 * - splitting cracks along the bar (Tepfers 1979): the wedging of the bar's ribs cracks the cover from the bar out to the member's faces, in planes that hold the bar's
 *   way. Each side of the box that is not a face of the member is broken off by one: the plane along the bar through the deepest corner of that side, turned round the bar as
 *   far as it can (up to 45°: further, it breaks the next side) while it keeps off the front of the radial cracks round the bar it starts from (somewhere between the bar and
 *   e = 0.486·c_y, `GRIP_RING`) and runs out on its own side of the bar, across the lump no nearer it than that front; its way round and its front drawn by the seed. So its
 *   tilt is the cover’s: the cracks run from round the bar to the corners of the cover, and two on either side of the bar never meet.
 * The cracks never cut into the bar (`bar`, in the lump's frame, `radius` the bar's): over the lump's length but the grain at each end, the bar is inside it. `seed` picks the
 * cracks: the same block gives the same lump. A lump with no bar is one piece, its sides broken off as if a bar ran along its middle.
 */
export function lumpFaces(size: Vec3, bar: readonly [Vec3, Vec3] | undefined, radius: number, seed: number, grain: number, cast?: LumpCast): Face[] {
  const rnd = createRng(seed)
  const e: Vec3 = [size[0] / 2, size[1] / 2, size[2] / 2]
  // along the bar (the axis it runs most along), or the lump's longest axis
  const raw = bar ? sub(bar[1], bar[0]) : axis(size.indexOf(Math.max(...size)))
  const k = [0, 1, 2].reduce((best, i) => (Math.abs(raw[i]!) > Math.abs(raw[best]!) ? i : best), 0)
  const across = [0, 1, 2].filter((i) => i !== k) as [number, number]
  const line = bar ?? ([axis(k, -e[k]!), axis(k, e[k]!)] as const)
  const pieces = bar ? Math.max(1, Math.round(size[k]! / crackSpacing(size, across, line, radius))) : 1
  const dir = unit(sub(line[1], line[0]))
  const onBar = (z: number): Vec3 => {
    const t = (z - line[0][k]!) / (line[1][k]! - line[0][k]!)
    return [line[0][0] + (line[1][0] - line[0][0]) * t, line[0][1] + (line[1][1] - line[0][1]) * t, line[0][2] + (line[1][2] - line[0][2]) * t]
  }
  // the stretch of bar the lump keeps round it: all its length but a grain at each end
  const core = Math.max(0, e[k]! - grain)
  // a crack across the bar, straying from square to it (`s`, either way along the bar) by up to a grain over the lump's width
  const crossNormal = (s: Vec3): Vec3 => {
    const turn = 2 * Math.PI * rnd()
    const t: Vec3 = [0, 0, 0]
    t[across[0]] = Math.cos(turn)
    t[across[1]] = Math.sin(turn)
    const span = Math.abs(t[across[0]]!) * size[across[0]]! + Math.abs(t[across[1]]!) * size[across[1]]!
    const slope = (rnd() * Math.min(grain, span)) / Math.max(span, 1e-6)
    return unit([s[0] + slope * t[0], s[1] + slope * t[1], s[2] + slope * t[2]])
  }
  const cracks = Array.from({ length: pieces - 1 }, (_, j) => {
    const n = crossNormal(axis(k))
    return { n, d: dot(n, onBar(-e[k]! + ((j + 1) * size[k]!) / pieces)) }
  })
  // how far out the plane of normal `n` has to stay over the stretch of bar in [lo, hi] along it, not to cut into it
  const reachOf = (n: Vec3, lo: number, hi: number): number => {
    const a = Math.max(lo, -core), b = Math.min(hi, core)
    const ends = a <= b ? [onBar(a), onBar(b)] : [onBar(Math.max(-core, Math.min(core, (lo + hi) / 2)))]
    return Math.max(...ends.map((p) => dot(n, p))) + radius * Math.sqrt(Math.max(0, 1 - dot(n, dir) ** 2))
  }
  // the cover of the bar in the lump (from the bar's axis, c_y = c + φ/2) and the ring round it the splitting cracks keep off
  const middle = onBar((line[0][k]! + line[1][k]!) / 2)
  const coverY = Math.max(radius, Math.min(...across.map((i) => e[i]! - Math.abs(middle[i]!))))
  const peak = Math.max(radius, GRIP_RING * coverY)
  const isCast = (s: Vec3): boolean => (cast?.sides ?? []).some((c) => dot(c, s) > 0.999) || (cast?.tube !== undefined && Math.abs(dot(s, unit(cast.tube.way))) < 1e-6 && Math.abs(dot(s, tubeRadial(cast.tube))) > 0.999)
  const out: Face[] = []
  for (let j = 0; j < pieces; j++) {
    let faces = boxFaces(e)
    const lo = -e[k]! + (j * size[k]!) / pieces
    const hi = -e[k]! + ((j + 1) * size[k]!) / pieces
    if (j > 0) faces = clip(faces, cracks[j - 1]!.n.map((x) => -x) as Vec3, -cracks[j - 1]!.d)
    if (j < pieces - 1) faces = clip(faces, cracks[j]!.n, cracks[j]!.d)
    // the splitting cracks: each side across the bar that is not a face of the member, broken off along the bar through its deepest corner, turned round the bar as far as
    // the front of the radial cracks round it lets the crack
    for (const i of across)
      for (const sign of [1, -1]) {
        const s = axis(i, sign)
        if (isCast(s)) continue
        const side = cross(axis(k), s)
        const way = rnd() < 0.5 ? 1 : -1
        // the front of the radial cracks it starts from (`GRIP_RING`)
        let grip = radius + rnd() * (peak - radius)
        const normalAt = (beta: number): Vec3 => unit([s[0] * Math.cos(beta) + way * side[0] * Math.sin(beta), s[1] * Math.cos(beta) + way * side[1] * Math.sin(beta), s[2] * Math.cos(beta) + way * side[2] * Math.sin(beta)])
        const pts = corners(faces)
        const top = Math.max(...pts.map((p) => dot(s, p)))
        const face = pts.filter((p) => dot(s, p) >= top - 1e-9)
        const ends = [onBar(lo), onBar(hi)]
        const barSide = Math.max(...ends.map((p) => dot(s, p)))
        // it keeps off the front round the bar, and runs out on its own side of it: across the lump it comes no nearer the bar than the front
        let held = true
        const fits = (beta: number): boolean => {
          const n = normalAt(beta)
          const d = Math.min(...face.map((p) => dot(n, p)))
          if (held && d < Math.max(reachOf(n, lo, hi), Math.max(...ends.map((p) => dot(n, p))) + grip)) return false
          const cut = clip(faces, n, d).at(-1) ?? []
          return cut.every((p) => dot(s, p) >= barSide + grip - 1e-9)
        }
        // a bar nearer the side than the drawn front: the crack starts at the bar itself; a bar out of the side: the cover there is gone, and the crack runs from the
        // bar's middle (no face of the block is left either way)
        if (!fits(0)) grip = radius
        if (!fits(0)) [grip, held] = [0, false]
        let beta = 0
        if (fits(0)) {
          // a crack that leans from its side more than from the next side is the next side's
          let [a, b] = [0, Math.PI / 4]
          if (fits(b)) a = b
          else for (let it = 0; it < 30; it++) [a, b] = fits((a + b) / 2) ? [(a + b) / 2, b] : [a, (a + b) / 2]
          beta = a
        }
        const n = normalAt(beta)
        faces = clip(faces, n, held ? Math.max(Math.min(...face.map((p) => dot(n, p))), reachOf(n, lo, hi)) : Math.min(...face.map((p) => dot(n, p))))
      }
    // the ends of the lump: cracks across the bar through the deepest corner of the end, so no face of the box is left there
    for (const [end, s] of [[j === 0, axis(k, -1)], [j === pieces - 1, axis(k)]] as const) {
      if (!end || isCast(s)) continue
      const n = crossNormal(s)
      const pts = corners(faces)
      const top = Math.max(...pts.map((p) => dot(s, p)))
      const face = pts.filter((p) => dot(s, p) >= top - 1e-9)
      faces = clip(faces, n, Math.max(Math.min(...face.map((p) => dot(n, p))), reachOf(n, lo, hi)))
    }
    out.push(...(cast?.tube ? roundFaces(faces, cast.tube) : faces))
  }
  return out
}

/** The way from the axis of `tube` to the lump's middle (the origin of its frame), across the axis. */
const tubeRadial = (tube: NonNullable<LumpCast['tube']>): Vec3 => {
  const way = unit(tube.way)
  const to = sub([0, 0, 0], tube.axis)
  return unit(sub(to, [way[0] * dot(to, way), way[1] * dot(to, way), way[2] * dot(to, way)]))
}

/**
 * The convex solid `faces` laid on the round faces of `tube`: cut into slices round its axis no wider than lets a chord keep within `ROUND_SAG` of the outer face, each
 * slice within the chord of the outer face and out of the plane touching the inner face at its middle (the inner face is hollow: a solid of slices draws it). The faces
 * the slices meet on are inside the lump and are not drawn.
 */
const roundFaces = (faces: readonly Face[], tube: NonNullable<LumpCast['tube']>): Face[] => {
  const way = unit(tube.way)
  const r0 = tubeRadial(tube)
  const t0 = cross(way, r0)
  const angle = (p: Vec3): number => {
    const q = sub(p, tube.axis)
    return Math.atan2(dot(q, t0), dot(q, r0))
  }
  const angles = corners(faces).map(angle)
  const [from, to] = [Math.min(...angles), Math.max(...angles)]
  const step = 2 * Math.acos(1 - ROUND_SAG / tube.outer)
  const count = Math.max(1, Math.ceil((to - from) / step))
  const at = (theta: number, a: Vec3, b: Vec3): Vec3 => [a[0] * Math.cos(theta) + b[0] * Math.sin(theta), a[1] * Math.cos(theta) + b[1] * Math.sin(theta), a[2] * Math.cos(theta) + b[2] * Math.sin(theta)]
  const out: Face[] = []
  for (let i = 0; i < count; i++) {
    const [a, b] = [from + ((to - from) * i) / count, from + ((to - from) * (i + 1)) / count]
    // the planes through the axis at either side of the slice, the lump kept between them
    const ma = at(a + Math.PI / 2, r0, t0), mb = at(b + Math.PI / 2, r0, t0)
    let slice = [...faces]
    const bounds: Array<{ n: Vec3; d: number }> = []
    if (i > 0) bounds.push({ n: ma.map((x) => -x) as Vec3, d: -dot(ma, tube.axis) })
    if (i < count - 1) bounds.push({ n: mb, d: dot(mb, tube.axis) })
    for (const { n, d } of bounds) slice = clip(slice, n, d)
    const u = at((a + b) / 2, r0, t0)
    slice = clip(slice, u, dot(u, tube.axis) + tube.outer * Math.cos((b - a) / 2))
    slice = clip(slice, u.map((x) => -x) as Vec3, -(dot(u, tube.axis) + tube.inner))
    out.push(...slice.filter((f) => !bounds.some(({ n, d }) => f.every((p) => Math.abs(dot(n, p) - d) < 1e-9))))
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

/** Cubic metres inside the closed solid of `triangles` (flat positions, wound to look out of it, as `lumpTriangles` gives them): the sum of the signed tetrahedra each triangle makes with the origin. */
export function solidVolume(triangles: readonly number[]): number {
  let six = 0
  for (let i = 0; i + 8 < triangles.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = triangles.slice(i, i + 9) as [number, number, number, number, number, number, number, number, number]
    six += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)
  }
  return Math.abs(six) / 6
}
