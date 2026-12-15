import type { THREE_NS, Three } from '../three'
import type { V3 } from './kit'
import { monotone, ringPoint, smooth } from './loft'
import type { Ring } from './loft'

export type HairStyle = 'none' | 'short' | 'medium' | 'long' | 'tied'
export const HAIR_STYLES: readonly HairStyle[] = ['none', 'short', 'medium', 'long', 'tied']

/** An ellipsoid the hair keeps clear of (an ear), in the head joint's frame. */
export type HairObstacle = { readonly center: V3; readonly semi: V3 }

/**
 * What the hair is shaped from, all in the head joint's frame (metres) and all read from the head as drawn: the rings of the head surface (crown first), the skull's
 * ellipsoid, the brow and face plane, the ears, and how far down the shoulders are. Nothing here is a size of its own: every length below is a share of the head's height.
 */
export type HairInput = {
  readonly rings: readonly Ring[]
  readonly top: number
  readonly cy: number
  readonly semi: V3
  readonly height: number
  readonly brow: number
  readonly mouth: number
  readonly ears: readonly HairObstacle[]
  /** The height of the top of the shoulders under the head at rest (the neck's base), head frame. */
  readonly shoulders: number
}

/**
 * The shell of a hair cut (the hair cap of real-time stylised characters: one closed volume over the scalp, sculpted, instead of strands). `thickness` is the shell's
 * outer offset over the crown, `edge` at the hairline, as shares of the head height; `hang` the length the hair falls below its hairline at the back and at the sides (a
 * share of the head height, or `shoulders` to rest on them); `locks` the depth of the clumps of the hanging part; `tail` a gathered tail at the back.
 */
type Cut = {
  readonly thickness: number
  readonly edge: number
  readonly hang: number | 'shoulders'
  readonly locks: number
  readonly tail: boolean
}
const CUTS: Record<Exclude<HairStyle, 'none'>, Cut> = {
  short: { thickness: 0.045, edge: 0.012, hang: 0, locks: 0, tail: false },
  medium: { thickness: 0.075, edge: 0.03, hang: 0.45, locks: 0.18, tail: false },
  long: { thickness: 0.085, edge: 0.035, hang: 'shoulders', locks: 0.22, tail: false },
  tied: { thickness: 0.035, edge: 0.012, hang: 0, locks: 0, tail: true },
}

/**
 * Ratios of the drawing: where the hairline sits (the front a share of the forehead above the brow, as the face's thirds put it; at the side just over the ear; at the
 * back the nape a share of the head height under the head joint), the gap between the scalp and the inside of the shell (2 mm, CLAUDE.md section 13), the columns and
 * rows of the shell, the azimuth from which the hair may fall (never in front of the face) and the tail's size.
 */
const HAIRLINE_OF_FOREHEAD = 0.38
const TEMPLE_RISE = 0.03
const OVER_EAR = 0.03
const NAPE_BELOW_JOINT = 0.12
const SCALP_GAP = 0.002
const COLUMNS = 48
const ROWS = 22
const FALL_FROM = 0.32 * Math.PI
const FALL_FULL = 0.5 * Math.PI
const LOCKS = 9
const TAIL_RADIUS = 0.11
const TAIL_LENGTH = 0.95
const TAIL_RINGS = 12
const TAIL_SEGMENTS = 12
const TAU = Math.PI * 2

/** The ring of the head surface at height y (interpolated between the drawn rings; over the top ring, the crown closes as an ellipse to the top of the head). */
const ringAtOf = (rings: readonly Ring[], top: number) => {
  const first = rings[0]!
  return (y: number): Ring => {
    if (y >= first.y) {
      const t = Math.min(1, (y - first.y) / Math.max(1e-6, top - first.y))
      const k = Math.sqrt(Math.max(0, 1 - t * t))
      return { ...first, y, breadth: first.breadth * k, depth: first.depth * k }
    }
    let i = 0
    while (i < rings.length - 2 && rings[i + 1]!.y > y) i++
    const a = rings[i]!
    const b = rings[i + 1]!
    const u = Math.min(1, Math.max(0, (a.y - y) / (a.y - b.y)))
    const mix = (p: number, q: number): number => p + (q - p) * u
    return {
      y,
      breadth: mix(a.breadth, b.breadth),
      depth: mix(a.depth, b.depth),
      cz: mix(a.cz ?? 0, b.cz ?? 0),
      frontPower: mix(a.frontPower ?? 2, b.frontPower ?? 2),
    }
  }
}

/**
 * The hairline: its height at the azimuth `a` (0 the middle of the forehead, pi the nape). Across the forehead a share of the way from the brow to the top; the temple corner a
 * little higher; the sideburn down in front of the ear to the ear's middle; over the ear just above its top; behind it down to the nape, under the head joint.
 */
const hairlineOf = (input: HairInput): ((a: number) => number) => {
  const h = input.height
  const front = input.brow + HAIRLINE_OF_FOREHEAD * (input.top - input.brow)
  const ear = input.ears[0] ?? { center: [input.semi[0], input.cy - input.semi[1] / 2, 0] as V3, semi: [0, 0.1 * h, 0.06 * h] as V3 }
  // the ear's azimuth on the skull's ellipse, and how far around it reaches front and back
  const earAt = Math.atan2(Math.abs(ear.center[0]) / input.semi[0], ear.center[2] / input.semi[2])
  const earSpan = Math.atan2(ear.semi[2], input.semi[2])
  const earTop = ear.center[1] + ear.semi[1]
  const nape = -NAPE_BELOW_JOINT * h
  // the temple: the corner turns down to the brow's height and the sideburn runs down in front of the ear, so the hair edge there is nearly upright, as on a real head
  const sideburnAt = Math.min(0.43 * Math.PI, earAt - earSpan - 0.03 * Math.PI)
  const curve = monotone(
    [0, 0.25 * Math.PI, 0.36 * Math.PI, sideburnAt, earAt, earAt + earSpan + 0.08 * Math.PI, Math.PI],
    [front, front + TEMPLE_RISE * h, input.brow, ear.center[1], earTop + OVER_EAR * h, Math.min(ear.center[1] - 0.6 * ear.semi[1], (earTop + nape) / 2), nape],
  )
  return (a: number): number => curve(Math.abs(Math.atan2(Math.sin(a), Math.cos(a))))
}

/**
 * The hair of a cut as one closed, lit surface in the head joint's frame: an outer shell offset from the scalp (thick on the crown, thin at the hairline), an inner shell
 * 2 mm over the scalp, the rim that joins them along the hairline and, for the cuts that fall, a curtain that leaves the skull at its widest and hangs straight down (gravity)
 * at the back and the sides, never in front of the face, clear of the ears; a tied cut adds the gathered tail. One geometry, so one draw call.
 */
export const hairGeometry = (THREE: Three, input: HairInput, style: Exclude<HairStyle, 'none'>): THREE_NS.BufferGeometry => {
  const cut = CUTS[style]
  const h = input.height
  const ringAt = ringAtOf(input.rings, input.top)
  const hairline = hairlineOf(input)
  const [semiB, semiH] = input.semi
  const quarter = (semiH * Math.PI) / 2
  const yOf = (d: number): number => (d <= quarter ? input.cy + semiH * Math.cos(d / semiH) : input.cy - (d - quarter))
  const dOf = (y: number): number => (y >= input.cy ? semiH * Math.acos(Math.min(1, (y - input.cy) / semiH)) : quarter + (input.cy - y))
  const surface = (a: number, y: number): V3 => {
    const [x, z] = ringPoint(ringAt(y), a)
    return [x, y, z]
  }
  /** The outward normal of the head surface at (a, y), from the surface's own tangents. */
  const normal = (a: number, d: number): V3 => {
    const e = 1e-3
    const pa = surface(a + e, yOf(d))
    const ma = surface(a - e, yOf(d))
    const pd = surface(a, yOf(d + e * semiH))
    const md = surface(a, yOf(Math.max(0, d - e * semiH)))
    const ta: V3 = [pa[0] - ma[0], pa[1] - ma[1], pa[2] - ma[2]]
    const td: V3 = [pd[0] - md[0], pd[1] - md[1], pd[2] - md[2]]
    let n: V3 = [ta[1] * td[2] - ta[2] * td[1], ta[2] * td[0] - ta[0] * td[2], ta[0] * td[1] - ta[1] * td[0]]
    const at = surface(a, yOf(d))
    const out: V3 = [at[0] / semiB, (at[1] - input.cy) / semiH, at[2] / input.semi[2]]
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = [-n[0], -n[1], -n[2]]
    const length = Math.hypot(...n)
    if (length < 1e-9) return [out[0], out[1], out[2]]
    return [n[0] / length, n[1] / length, n[2] / length]
  }
  /** How far the hair falls below the hairline at the azimuth a: nothing over the face, the full length from the side back. */
  const fall = (a: number): number => {
    const w = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
    return smooth((w - FALL_FROM) / (FALL_FULL - FALL_FROM))
  }
  const endOf = (a: number): number => {
    const line = hairline(a)
    if (cut.hang === 0) return line
    const w = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
    // the length falls from the hairline; resting on the shoulders it stops just over them at the side and lower down the back
    const end = cut.hang === 'shoulders' ? input.shoulders + (0.08 - 0.5 * smooth((w - FALL_FULL) / (Math.PI - FALL_FULL))) * h : Math.min(line, input.mouth) - cut.hang * h * (0.6 + 0.4 * smooth((w - FALL_FULL) / (Math.PI - FALL_FULL)))
    // the locks: the lower edge is a little uneven, as hair cut and fallen in clumps
    const ragged = cut.locks * 0.12 * h * Math.cos(LOCKS * a)
    return line + (Math.min(line, end + ragged) - line) * fall(a)
  }
  /** Keeps a point out of the ears (pushed out along the line from the ear's centre). */
  const clearOfEars = (p: [number, number, number], gap: number): void => {
    for (const ear of input.ears) {
      const q = [(p[0] - ear.center[0]) / (ear.semi[0] + gap), (p[1] - ear.center[1]) / (ear.semi[1] + gap), (p[2] - ear.center[2]) / (ear.semi[2] + gap)] as const
      const r = Math.hypot(...q)
      if (r >= 1 || r < 1e-9) continue
      p[0] = ear.center[0] + (q[0] / r) * (ear.semi[0] + gap)
      p[1] = ear.center[1] + (q[1] / r) * (ear.semi[1] + gap)
      p[2] = ear.center[2] + (q[2] / r) * (ear.semi[2] + gap)
    }
  }

  const positions: number[] = []
  const indices: number[] = []
  const push = (p: readonly number[]): number => {
    positions.push(p[0]!, p[1]!, p[2]!)
    return positions.length / 3 - 1
  }
  // the two shells, column by column from the crown down to the end of the hair
  const outer: number[][] = []
  const inner: number[][] = []
  for (let c = 0; c < COLUMNS; c++) {
    const a = (c / COLUMNS) * TAU
    const line = hairline(a)
    const dLine = dOf(line)
    const dEnd = dOf(endOf(a))
    const outs: number[] = []
    const ins: number[] = []
    const widest = { outer: 0, inner: 0, ox: 0, oz: 0, ix: 0, iz: 0 }
    const lock = 1 + cut.locks * Math.cos(LOCKS * a + 0.7)
    for (let r = 1; r <= ROWS; r++) {
      const d = (dEnd * r) / ROWS
      const y = yOf(d)
      const s = surface(a, y)
      const n = normal(a, d)
      // thick over the crown, thinning to the hairline; the hanging part keeps the edge's thickness, in clumps
      const onScalp = Math.min(1, d / Math.max(1e-6, dLine))
      const below = d > dLine ? Math.min(1, (d - dLine) / Math.max(1e-6, dEnd - dLine)) : 0
      const thick = (cut.edge + (cut.thickness - cut.edge) * (1 - smooth((onScalp - 0.35) / 0.65))) * h * (below > 0 ? lock : 1)
      const o: [number, number, number] = [s[0] + n[0] * (SCALP_GAP + thick), s[1] + n[1] * (SCALP_GAP + thick), s[2] + n[2] * (SCALP_GAP + thick)]
      const i: [number, number, number] = [s[0] + n[0] * SCALP_GAP, s[1] + n[1] * SCALP_GAP, s[2] + n[2] * SCALP_GAP]
      if (cut.hang !== 0) {
        // gravity: once the column has passed the widest point of the skull it no longer follows the head in, it falls straight down
        const ro = Math.hypot(o[0], o[2])
        const flare = 1 + 0.15 * below * (lock - 1)
        if (ro < widest.outer) [o[0], o[1], o[2]] = [widest.ox * flare, y, widest.oz * flare]
        else Object.assign(widest, { outer: ro, ox: o[0], oz: o[2] })
        const ri = Math.hypot(i[0], i[2])
        if (ri < widest.inner) [i[0], i[1], i[2]] = [widest.ix, y, widest.iz]
        else Object.assign(widest, { inner: ri, ix: i[0], iz: i[2] })
      }
      clearOfEars(o, SCALP_GAP + thick)
      clearOfEars(i, SCALP_GAP)
      outs.push(push(o))
      ins.push(push(i))
    }
    outer.push(outs)
    inner.push(ins)
  }
  // the crown: one point of each shell over the top of the head
  const crownOuter = push([0, input.top + SCALP_GAP + cut.thickness * h, ringAt(input.top).cz ?? 0])
  const crownInner = push([0, input.top + SCALP_GAP, ringAt(input.top).cz ?? 0])
  for (let c = 0; c < COLUMNS; c++) {
    const next = (c + 1) % COLUMNS
    // columns turn towards +x (a = 0 ahead): the outer faces outward with (crown, c, next) seen from outside
    indices.push(crownOuter, outer[c]![0]!, outer[next]![0]!)
    indices.push(crownInner, inner[next]![0]!, inner[c]![0]!)
    for (let r = 0; r < ROWS - 1; r++) {
      const [a, b, d, e] = [outer[c]![r]!, outer[next]![r]!, outer[c]![r + 1]!, outer[next]![r + 1]!]
      indices.push(a, d, b, b, d, e)
      const [ia, ib, id, ie] = [inner[c]![r]!, inner[next]![r]!, inner[c]![r + 1]!, inner[next]![r + 1]!]
      indices.push(ia, ib, id, ib, ie, id)
    }
    // the rim along the end of the hair, from the outer shell in to the inner one
    const [oa, ob, ia, ib] = [outer[c]![ROWS - 1]!, outer[next]![ROWS - 1]!, inner[c]![ROWS - 1]!, inner[next]![ROWS - 1]!]
    indices.push(oa, ia, ob, ob, ia, ib)
  }
  if (cut.tail) {
    // the tail: gathered at the back of the head a little under the middle of the skull, it leaves the shell backwards and then hangs
    const ky = input.cy - 0.2 * semiH
    const ks = surface(Math.PI, ky)
    const kn = normal(Math.PI, dOf(ky))
    const r0 = TAIL_RADIUS * h
    const base: V3 = [0, ky + kn[1] * (SCALP_GAP + cut.thickness * h), ks[2] + kn[2] * (SCALP_GAP + cut.thickness * h)]
    const ringsStart = positions.length / 3
    for (let k = 0; k <= TAIL_RINGS; k++) {
      const t = k / TAIL_RINGS
      // the centre line: out from the head over the first part, then down under its own weight
      const out = r0 * (0.4 + 0.6 * smooth(t / 0.3))
      const y = base[1] - TAIL_LENGTH * h * t ** 1.3
      const radius = r0 * (k === 0 ? 0.55 : (0.75 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.4))) * (1 - 0.55 * t * t))
      for (let s = 0; s < TAIL_SEGMENTS; s++) {
        const phi = (s / TAIL_SEGMENTS) * TAU
        push([radius * Math.sin(phi), y, base[2] - out + radius * Math.cos(phi)])
      }
    }
    for (let k = 0; k < TAIL_RINGS; k++) {
      for (let s = 0; s < TAIL_SEGMENTS; s++) {
        const a = ringsStart + k * TAIL_SEGMENTS + s
        const b = ringsStart + k * TAIL_SEGMENTS + ((s + 1) % TAIL_SEGMENTS)
        const c = a + TAIL_SEGMENTS
        const d = b + TAIL_SEGMENTS
        indices.push(a, c, b, b, c, d)
      }
    }
    // the top of the tail closed where it leaves the shell, the end drawn to a tip
    const centre = push([0, base[1], base[2] - 0.4 * r0])
    for (let s = 0; s < TAIL_SEGMENTS; s++) indices.push(centre, ringsStart + s, ringsStart + ((s + 1) % TAIL_SEGMENTS))
    const tip = push([0, base[1] - TAIL_LENGTH * h - 0.03 * h, base[2] - r0])
    for (let s = 0; s < TAIL_SEGMENTS; s++) {
      const a = ringsStart + TAIL_RINGS * TAIL_SEGMENTS + s
      const b = ringsStart + TAIL_RINGS * TAIL_SEGMENTS + ((s + 1) % TAIL_SEGMENTS)
      indices.push(a, tip, b)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
