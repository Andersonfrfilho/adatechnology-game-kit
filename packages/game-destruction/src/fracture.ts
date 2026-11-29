import { quat } from './math'
import type { Fragment, FractureStyle, Quat, SplitForm, Vec3 } from './types'

/** A fragment in the part's local space (centre, size in the fragment's own axes, orientation relative to the part). */
export interface PlannedFragment {
  center: Vec3
  size: Vec3
  q: Quat
  shape: Fragment['shape']
  /** Share of the part's mass (unnormalised). */
  weight: number
  /** Cut from inside a stack of sheets (a page of a book), not from its cover. */
  inner?: boolean
}

export interface PlanInput {
  style: FractureStyle
  /** Bounding box dimensions in part axes. */
  dims: Vec3
  thickness: number
  /** Index 0..2 of the grain axis, if any. */
  grain?: number
  /** Impact point in part space. */
  hit: Vec3
  fragmentSize: [number, number]
  maxFragments: number
  rnd: () => number
  /** Thickness of one sheet of the material (`MaterialDef.sheet`): a `tear` part thicker than a few sheets comes apart as loose sheets. */
  sheet?: number
  /**
   * The part broke across at this point of its long axis (part space), not everywhere at once (`sever`): two stubs either side of a band `gap`
   * wide that comes apart in splinters. Used by `splinter` (a board, a batten, a beam).
   */
  cut?: { at: number; gap: number }
  /** How the wood-based material comes apart (`MaterialDef.splitForm`): slivers of many sizes, peeling plies, or crumbly lumps. */
  form?: SplitForm
  /**
   * The solids the part is made of (`PartSpec.solids`), in part space: each breaks on its own, with a share of `maxFragments` by its volume, so no fragment is cut
   * out of the air between them. Default: the one box `dims`.
   */
  solids?: ReadonlyArray<{ readonly center: Vec3; readonly size: Vec3 }>
}

interface Box {
  c: Vec3
  s: Vec3
}

/** Split a box into `count` pieces by cutting the largest piece along its longest allowed axis. */
const bsp = (root: Box, count: number, axes: number[], rnd: () => number): Box[] => {
  const pieces: Box[] = [root]
  const vol = (b: Box) => axes.reduce((v, a) => v * b.s[a], 1)
  while (pieces.length < count) {
    let bi = 0
    for (let i = 1; i < pieces.length; i++) if (vol(pieces[i]) > vol(pieces[bi])) bi = i
    const b = pieces[bi]
    let ax = axes[0]
    for (const a of axes) if (b.s[a] > b.s[ax]) ax = a
    if (b.s[ax] < 1e-4) break
    const r = 0.3 + 0.4 * rnd()
    const l1 = b.s[ax] * r
    const l2 = b.s[ax] - l1
    const c1: Vec3 = [b.c[0], b.c[1], b.c[2]]
    const c2: Vec3 = [b.c[0], b.c[1], b.c[2]]
    c1[ax] = b.c[ax] - b.s[ax] / 2 + l1 / 2
    c2[ax] = b.c[ax] + b.s[ax] / 2 - l2 / 2
    const s1: Vec3 = [b.s[0], b.s[1], b.s[2]]
    const s2: Vec3 = [b.s[0], b.s[1], b.s[2]]
    s1[ax] = l1
    s2[ax] = l2
    pieces[bi] = { c: c1, s: s1 }
    pieces.push({ c: c2, s: s2 })
  }
  return pieces
}

const parity = (p: [number, number, number]): number => {
  let inv = 0
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (p[i] > p[j]) inv++
  return inv % 2 === 0 ? 1 : -1
}

/** Orientation whose x, y, z axes are the part axes `ax`, `ay`, `az`, then rotated by `angle` around its own z. */
const frame = (ax: number, ay: number, az: number, angle = 0): Quat => {
  const e = (i: number): Vec3 => [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0]
  const z = e(az)
  const sg = parity([ax, ay, az])
  const q = quat.fromColumns(e(ax), e(ay), [z[0] * sg, z[1] * sg, z[2] * sg])
  return angle === 0 ? q : quat.mul(q, quat.fromAxisAngle([0, 0, 1], angle))
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/** Cut `box` into `count` pieces of uneven length along `axis`: each piece takes a random share between a quarter and seven quarters of the mean. */
const splitAlong = (box: Box, count: number, axis: number, rnd: () => number): Box[] => {
  const shares = Array.from({ length: count }, () => 0.25 + 1.5 * rnd())
  const total = shares.reduce((sum, share) => sum + share, 0)
  const out: Box[] = []
  let from = box.c[axis] - box.s[axis] / 2
  for (const share of shares) {
    const length = (box.s[axis] * share) / total
    const c: Vec3 = [box.c[0], box.c[1], box.c[2]]
    const size: Vec3 = [box.s[0], box.s[1], box.s[2]]
    c[axis] = from + length / 2
    size[axis] = length
    out.push({ c, s: size })
    from += length
  }
  return out
}

/**
 * Splinters along the grain (`grain`, default the longest axis) out of `box`: the cross-section is split into strands of uneven width, and each strand
 * breaks along the grain at uneven points, so the splinters come out long and short, thick and thin, never a stack of equal slats.
 */
const splinterBox = (inp: PlanInput, box: Box, limit = inp.maxFragments): PlannedFragment[] => {
  const { rnd } = inp
  const dims = box.s
  const [fmin, fmax] = inp.fragmentSize
  const g = inp.grain ?? [0, 1, 2].sort((a, b) => dims[b] - dims[a])[0]
  const [a, b] = [0, 1, 2].filter((i) => i !== g)
  const w = Math.max(fmin * 1.5, 0.01)
  const c = clamp(Math.round((dims[a] * dims[b]) / (w * w)), 3, Math.max(3, Math.floor(limit / 2)))
  const maxLen = fmax * 4
  const cells: Box[] = []
  // some strands split again unevenly across: thin needles beside thick splinters
  for (const cell of bsp(box, c, [a, b], rnd)) {
    const wide = cell.s[a] >= cell.s[b] ? a : b
    if (rnd() < 0.4 && cell.s[wide] > fmin * 0.5) for (const part of splitAlong(cell, 2, wide, rnd)) cells.push(part)
    else cells.push(cell)
  }
  const pieces: Box[] = []
  for (const cell of cells) {
    const extra = Math.floor(rnd() * 3)
    const k = Math.max(1, Math.ceil(dims[g] / maxLen)) + extra
    for (const p of splitAlong(cell, k, g, rnd)) pieces.push(p)
  }
  return pieces.slice(0, limit).map((p) => ({ center: p.c, size: [p.s[g], p.s[a], p.s[b]] as Vec3, q: frame(g, a, b), shape: 'splinter' as const, weight: p.s[0] * p.s[1] * p.s[2] }))
}

/**
 * Metres of plywood one ply stands for, and how far apart the peeled layers start (times their thickness). A sheet is at most `PLY_SHEET` thick: a part
 * of plywood thicker than a board (a kennel drawn as one box) is a hollow of panels, and comes apart in sheets that thin spread through its depth.
 */
const PLY = 0.003
const PLY_GAP = 0.6
const PLY_SHEET = 0.012

/**
 * Plywood coming apart: the glue lines let go and the sheet splits into two or three layers that start apart from each other, each torn into ragged
 * sheets, and about one piece in three a thin splinter along the face grain.
 */
const plyBreak = (inp: PlanInput, root: Box, limit: number): PlannedFragment[] => {
  const { rnd } = inp
  const dims = root.s
  const sorted = [0, 1, 2].sort((x, y) => dims[x] - dims[y])
  const t = sorted[0]
  const [u, v] = [sorted[1], sorted[2]].sort((x, y) => x - y)
  const along = dims[u] >= dims[v] ? u : v
  const across = along === u ? v : u
  const layers = clamp(Math.round(dims[t] / PLY / 2), 2, 3)
  const pitch = dims[t] / layers
  const th = Math.min(pitch, PLY_SHEET)
  const per = Math.max(2, Math.floor(limit / layers))
  const out: PlannedFragment[] = []
  for (let k = 0; k < layers; k++) {
    const layer: Box = { c: [root.c[0], root.c[1], root.c[2]], s: [dims[0], dims[1], dims[2]] }
    layer.c[t] = root.c[t] + (-dims[t] / 2 + (k + 0.5) * pitch) * (pitch > PLY_SHEET ? 1 : 1 + PLY_GAP)
    layer.s[t] = th
    for (const cell of bsp(layer, per, [u, v], rnd)) {
      if (out.length >= limit) return out
      if (rnd() < 0.35) {
        const strand = cell.s[across] * (0.15 + 0.2 * rnd())
        out.push({ center: cell.c, size: [cell.s[along], strand, th * 0.7], q: frame(along, across, t), shape: 'splinter', weight: cell.s[along] * strand * th })
      } else {
        out.push({ center: cell.c, size: [cell.s[u], cell.s[v], th], q: frame(u, v, t, (rnd() - 0.5) * 0.5), shape: 'scrap', weight: cell.s[u] * cell.s[v] * th })
      }
    }
  }
  return out
}

/** Crumbly lumps of a board with no grain (MDF): `count` lumps of uneven size out of `box`. */
const granules = (inp: PlanInput, box: Box, count: number): PlannedFragment[] =>
  bsp(box, count, [0, 1, 2], inp.rnd).map((b) => ({ center: b.c, size: b.s, q: quat.identity(), shape: 'chunk' as const, weight: b.s[0] * b.s[1] * b.s[2] }))

/** Lumps the broken edge of an MDF board crumbles into, besides its slabs. */
const CRUMBS = 6

/** Broken across at `at` along the longest axis: a stub each side and splinters (lumps for `snap`) out of the band `gap` wide between them. */
const severAt = (inp: PlanInput, root: Box, at: number, gap: number): PlannedFragment[] => {
  const dims = root.s
  const L = [0, 1, 2].sort((x, y) => dims[y] - dims[x])[0]
  const half = dims[L] / 2
  const lo = clamp(at - gap / 2, -half, half), hi = clamp(at + gap / 2, -half, half)
  const out: PlannedFragment[] = []
  // a stub of wood with fibre is laid long along its own x with the break at +x, so the renderer can tear that end into strands
  const fibrous = inp.form === 'slivers' || inp.form === 'plies'
  const [a, b] = [0, 1, 2].filter((i) => i !== L)
  const stub = (from: number, to: number, breakAtEnd: boolean) => {
    if (to - from < 0.02) return
    const c: Vec3 = [root.c[0], root.c[1], root.c[2]], sz: Vec3 = [dims[0], dims[1], dims[2]]
    c[L] = (from + to) / 2
    sz[L] = to - from
    const weight = sz[0] * sz[1] * sz[2]
    if (fibrous) out.push({ center: c, size: [sz[L], sz[a], sz[b]], q: frame(L, a, b, breakAtEnd ? 0 : Math.PI), shape: 'slab', weight })
    else out.push({ center: c, size: sz, q: quat.identity(), shape: 'slab', weight })
  }
  stub(-half, lo, true)
  stub(hi, half, false)
  const band: Box = { c: [root.c[0], root.c[1], root.c[2]], s: [dims[0], dims[1], dims[2]] }
  band.c[L] = (lo + hi) / 2
  band.s[L] = Math.max(hi - lo, 0.01)
  // a snapping board (MDF, plastic) crumbles in the band; the splinters of a splintering one lie along the grain when it runs across the cut,
  // else they are short slivers of the band
  const room = inp.maxFragments - out.length
  if (inp.style === 'snap' && inp.form === 'plies') for (const p of plyBreak(inp, band, Math.max(3, room))) out.push(p)
  else if (inp.style === 'snap' && inp.form === 'granules') for (const p of granules(inp, band, clamp(room, 3, 12))) out.push(p)
  else if (inp.style === 'snap') {
    for (const b of bsp(band, Math.max(3, Math.min(6, room)), [0, 1, 2], inp.rnd)) out.push({ center: b.c, size: b.s, q: quat.identity(), shape: 'chunk', weight: b.s[0] * b.s[1] * b.s[2] })
  } else for (const p of splinterBox(inp, band, Math.max(3, inp.maxFragments - out.length))) out.push(p)
  return out
}

/** Leaves of a stack torn apart (a book, a ream): `layers` of thin scraps through the thickness, a little askew; one scrap in four is cover, the rest pages. */
const tearStack = (inp: PlanInput, root: Box, t: number, u: number, v: number, n: number, sheet: number): PlannedFragment[] => {
  const { dims, rnd, maxFragments } = inp
  const layers = clamp(Math.ceil(dims[t] / STACK_LAYER), 2, 4)
  const per = clamp(n, 3, Math.max(3, Math.floor(maxFragments / layers)))
  const out: PlannedFragment[] = []
  for (let k = 0; k < layers; k++) {
    const off = -dims[t] / 2 + ((k + 0.5) * dims[t]) / layers
    for (const b of bsp(root, per, [u, v], rnd)) {
      if (out.length >= maxFragments) return out
      const c: Vec3 = [b.c[0], b.c[1], b.c[2]]
      c[t] = off
      out.push({ center: c, size: [b.s[u], b.s[v], sheet], q: frame(u, v, t, (rnd() - 0.5) * 0.8), shape: 'scrap', weight: b.s[u] * b.s[v], inner: out.length % 4 !== 0 })
    }
  }
  return out
}

/**
 * Plates out of a sheet `th` thick (`root`, thin along `t`), cracked out from where it was hit: rings round the hit cut in sectors, each piece an irregular polygon
 * (`shard`) no wider than `cap`. Glass shatters this way, and so does a board with no grain (MDF, a plastic wall): cracks run out from the hole, not along straight cuts.
 */
const radialPlates = (inp: PlanInput, root: Box, axes: { t: number; u: number; v: number }, n: number, th: number, cap: number, fit = false): PlannedFragment[] => {
  const { rnd, maxFragments } = inp
  const { t, u, v } = axes
  const dims = root.s
  const out: PlannedFragment[] = []
  const Hu = dims[u] / 2, Hv = dims[v] / 2
  const hu = clamp(inp.hit[u] - root.c[u], -Hu * 0.95, Hu * 0.95)
  const hv = clamp(inp.hit[v] - root.c[v], -Hv * 0.95, Hv * 0.95)
  const R = Math.max(Math.hypot(Hu + Math.abs(hu), Hv + Math.abs(hv)), 0.02)
  const sectors = clamp(Math.round(Math.sqrt(n * 1.6)), Math.min(5, n), 10)
  const rings = Math.max(1, Math.ceil(n / sectors))
  const radii: number[] = []
  for (let k = 0; k <= rings; k++) radii.push(R * Math.pow(k / rings, 1.3))
  for (let j = 0; j < sectors && out.length < maxFragments; j++) {
    const theta = (j + (rnd() - 0.5) * 0.4) * ((Math.PI * 2) / sectors)
    for (let k = 0; k < rings && out.length < maxFragments; k++) {
      const rm = (radii[k] + radii[k + 1]) / 2
      const cu = hu + rm * Math.cos(theta)
      const cv = hv + rm * Math.sin(theta)
      if (Math.abs(cu) > Hu + 0.01 || Math.abs(cv) > Hv + 0.01) continue
      const radial = clamp(radii[k + 1] - radii[k], 0.01, cap)
      const tang = clamp(radii[k + 1] * ((Math.PI * 2) / sectors) * 0.9, 0.01, cap)
      const c: Vec3 = [root.c[0], root.c[1], root.c[2]]
      c[u] = root.c[u] + clamp(cu, -Hu * 0.98, Hu * 0.98)
      c[v] = root.c[v] + clamp(cv, -Hv * 0.98, Hv * 0.98)
      // a plate of a board (`fit`) stays inside the board: turned by `theta`, its box would reach past the board's edge into what the board is joined to; it moves in
      // from the edge, and only one wider than the board is made smaller
      const shrink = fit ? fitInside(radial, tang, theta, Hu, Hv) : 1
      if (fit) {
        const reach = reachOf(radial * shrink, tang * shrink, theta)
        c[u] = root.c[u] + clamp(c[u] - root.c[u], -(Hu - reach[0]), Hu - reach[0])
        c[v] = root.c[v] + clamp(c[v] - root.c[v], -(Hv - reach[1]), Hv - reach[1])
      }
      out.push({ center: c, size: [radial * shrink, tang * shrink, th], q: frame(u, v, t, theta), shape: 'shard', weight: radial * tang * shrink * shrink })
    }
  }
  if (out.length === 0) out.push({ center: [root.c[0], root.c[1], root.c[2]], size: [dims[u], dims[v], th], q: frame(u, v, t), shape: 'shard', weight: 1 })
  return out
}

/** How far a `radial` x `tang` plate turned by `theta` in its plane reaches from its centre along the plane's two axes. */
const reachOf = (radial: number, tang: number, theta: number): [number, number] => {
  const cos = Math.abs(Math.cos(theta)), sin = Math.abs(Math.sin(theta))
  return [(cos * radial + sin * tang) / 2, (sin * radial + cos * tang) / 2]
}

/** The share (at most 1) a plate turned by `theta` is scaled by so that it fits across a board `2 * halfU` by `2 * halfV`. */
const fitInside = (radial: number, tang: number, theta: number, halfU: number, halfV: number): number => {
  const [reachU, reachV] = reachOf(radial, tang, theta)
  return Math.min(halfU / Math.max(reachU, 1e-9), halfV / Math.max(reachV, 1e-9), 1)
}

/** Metres of a stack of sheets that one layer of scraps stands for. */
const STACK_LAYER = 0.012

/** Volume of the solids under this (m³) counts as this, so a speck still gets its fragment's share of the budget. */
const SOLID_VOLUME_MIN = 1e-6

/**
 * Deterministic fragment layout for a failed part, in part space. A part made of several solids (`solids`: the boards of a cabinet) breaks solid by solid, each with
 * a share of `maxFragments` by its volume (at least one: a small solid comes off whole), and the point it was hit as seen from that solid.
 */
export const planFragments = (inp: PlanInput): PlannedFragment[] => {
  const solids = inp.solids
  if (!solids || solids.length < 2) return planBox(inp)
  const volumes = solids.map((solid) => Math.max(SOLID_VOLUME_MIN, solid.size[0] * solid.size[1] * solid.size[2]))
  const total = volumes.reduce((sum, volume) => sum + volume, 0)
  const out: PlannedFragment[] = []
  solids.forEach((solid, i) => {
    const share = Math.max(1, Math.round((inp.maxFragments * volumes[i]!) / total))
    const hit: Vec3 = [inp.hit[0] - solid.center[0], inp.hit[1] - solid.center[1], inp.hit[2] - solid.center[2]]
    // a long board of the part still breaks across where the part was hit only if that cut falls inside it
    const { cut, solids: _all, ...rest } = inp
    const along = cut ? [0, 1, 2].sort((a, b) => solid.size[b]! - solid.size[a]!)[0]! : -1
    const inside = cut && Math.abs(cut.at - solid.center[along]!) < solid.size[along]! / 2 ? { cut: { at: cut.at - solid.center[along]!, gap: cut.gap } } : {}
    for (const f of planBox({ ...rest, ...inside, dims: [solid.size[0], solid.size[1], solid.size[2]], hit, maxFragments: share, thickness: Math.min(inp.thickness, Math.min(...solid.size)) })) {
      out.push({ ...f, center: [f.center[0] + solid.center[0], f.center[1] + solid.center[1], f.center[2] + solid.center[2]] })
    }
  })
  return out
}

/** The fragment layout of one solid box `dims` centred on the part's origin. */
const planBox = (inp: PlanInput): PlannedFragment[] => {
  const { style, dims, rnd, maxFragments } = inp
  const [fmin, fmax] = inp.fragmentSize
  const mean = (fmin + fmax) / 2
  const root: Box = { c: [0, 0, 0], s: [dims[0], dims[1], dims[2]] }
  const idq = quat.identity()
  const out: PlannedFragment[] = []
  const sorted = [0, 1, 2].sort((a, b) => dims[a] - dims[b])
  const t = sorted[0]
  const [u, v] = [sorted[1], sorted[2]].sort((a, b) => a - b)

  if (style === 'snap') {
    if (inp.cut) return severAt(inp, root, inp.cut.at, inp.cut.gap)
    if (inp.form === 'plies') return plyBreak(inp, root, maxFragments)
    const thinBoard = dims[t] < Math.min(dims[u], dims[v]) / 4
    if (thinBoard && inp.form !== 'slivers') {
      // a board with no grain (MDF, a plastic wall, a sheet) cracks out from where it was hit into irregular plates, as a panel breaks round the hole a round
      // punched: never into straight-cut rectangles. Each plate is as thick as the board and no wider than the material's pieces
      const crumbled = inp.form === 'granules' ? CRUMBS : 0
      const plates = clamp(Math.round((dims[u] * dims[v]) / (mean * mean)), 6, Math.max(6, maxFragments - crumbled))
      for (const f of radialPlates(inp, root, { t, u, v }, plates, dims[t], fmax * 1.5, true)) out.push({ ...f, weight: f.size[0] * f.size[1] * dims[t] })
    } else {
      const n = Math.min(maxFragments, 2 + Math.floor(rnd() * 3))
      for (const b of bsp(root, n, [0, 1, 2], rnd)) out.push({ center: b.c, size: b.s, q: idq, shape: 'slab', weight: b.s[0] * b.s[1] * b.s[2] })
    }
    if (inp.form !== 'granules') return out
    // the broken edges of an MDF board crumble: lumps out of a band around the point it broke at, sharing the mass with the slabs
    const crumbs = Math.min(CRUMBS, maxFragments - out.length)
    if (crumbs <= 0) return out
    const band: Box = { c: [0, 0, 0], s: [0, 0, 0] }
    for (let i = 0; i < 3; i++) {
      band.s[i] = Math.min(dims[i], Math.max(fmin, dims[i] * 0.2))
      band.c[i] = clamp(inp.hit[i], -dims[i] / 2 + band.s[i] / 2, dims[i] / 2 - band.s[i] / 2)
    }
    for (const p of granules(inp, band, crumbs)) out.push({ ...p, weight: p.weight * 0.5 })
    return out
  }
  if (style === 'crumble' || style === 'none') {
    const n = clamp(Math.ceil((dims[0] * dims[1] * dims[2]) / (mean * mean * mean)), 4, maxFragments)
    for (const b of bsp(root, n, [0, 1, 2], rnd)) out.push({ center: b.c, size: b.s, q: idq, shape: 'chunk', weight: b.s[0] * b.s[1] * b.s[2] })
    return out
  }
  if (style === 'splinter') {
    if (inp.cut) return severAt(inp, root, inp.cut.at, inp.cut.gap)
    for (const p of splinterBox(inp, root)) out.push(p)
    return out
  }
  if (style === 'tear') {
    // a block of a material that tears in lumps (foam: `splitForm` granules) is not a sheet: it tears into lumps of its own size, not into slabs as thick as the block
    if (inp.form === 'granules') return granules(inp, root, clamp(Math.ceil((dims[0] * dims[1] * dims[2]) / (mean * mean * mean)), 3, maxFragments))
    const n = clamp(Math.round((dims[u] * dims[v]) / (mean * mean)), 3, maxFragments)
    const sheet = inp.sheet ?? 0
    if (sheet > 0 && dims[t] > sheet * 4) return tearStack(inp, root, t, u, v, n, sheet)
    const th = Math.min(inp.thickness, dims[t])
    for (const b of bsp(root, n, [u, v], rnd)) {
      out.push({ center: [b.c[0], b.c[1], b.c[2]], size: [b.s[u], b.s[v], th], q: frame(u, v, t), shape: 'scrap', weight: b.s[u] * b.s[v] })
    }
    return out
  }
  // shatter: thin shards radiating from the impact
  const n = clamp(Math.round((dims[u] * dims[v]) / (mean * mean)), 6, maxFragments)
  return radialPlates(inp, root, { t, u, v }, n, Math.min(inp.thickness, dims[t]), fmax * 1.5)
}
