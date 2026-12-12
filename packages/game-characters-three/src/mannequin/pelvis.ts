import { ringPoint, smooth } from './loft'
import type { Ring } from './loft'

const TAU = Math.PI * 2

/**
 * Ratios of the drawing, not anatomy: how much of the hips' depth the gluteal cleft is at its deepest and how wide it is (a share of the breadth), how far above the hips it
 * fades into the sacrum (a share of the pelvis's height), how round the hips section may be at the back and sides (the exponent cap; the front keeps the measured one) and how much of the way down the carry from hips to thighs is done, how far inside the thigh the lower end goes, how
 * thick the web that closes the perineum is (a share of the thigh's half depth) and how many rings carry the hips down into the thighs.
 */
const CLEFT_OF_DEPTH = 0.1
const CLEFT_OF_BREADTH = 0.1
const CLEFT_FADE_OF_TOP = 0.7
const SHAPE_CAP = 2.6
const INSIDE_THIGH = 0.008
const CARRY_SHARE = 0.9
const WEB_OF_THIGH = 0.15
const OVER_THIGH_EDGE = 0.002
const DOWN_STEPS = [0.05, 0.11, 0.18, 0.27, 0.38, 0.5, 0.63, 0.77, 0.9, 1]
const UP_STEPS = 4

type Point = readonly [number, number]
export type PelvisSpec = {
  /** The pelvis piece's height above the hip joints' level (up to the lumbosacral joint, less its gap). */
  readonly top: number
  /** The trunk's surface `up` metres above the hip joints' level (the torso levels' curves: breadth, depth in front of and behind the spine line, exponent). */
  readonly trunkAt: (up: number) => { readonly breadth: number; readonly front: number; readonly back: number; readonly shape: number }
  /** How far down the pelvis goes (the gluteal fold and the crotch), below the hip joints' level. */
  readonly fold: number
  /** How far below the hip joint the thigh piece starts. */
  readonly thighStart: number
  /** The left thigh `down` metres below the hip joint, in the pelvis frame: the x of its centre and its half breadth and half depth. */
  readonly thighAt: (down: number) => { readonly cx: number; readonly rx: number; readonly rz: number }
  /** Vertices around each ring (the loft's). */
  readonly segments: number
}

/** Moves and stretches the points so that their extents are exactly the declared ones. */
const fitted = (points: readonly Point[], breadth: number, depth: number, cz: number): Point[] => {
  const xs = points.map((p) => p[0])
  const zs = points.map((p) => p[1])
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  const z0 = Math.min(...zs)
  const z1 = Math.max(...zs)
  return points.map(([x, z]) => [-breadth / 2 + ((x - x0) * breadth) / (x1 - x0), cz - depth / 2 + ((z - z0) * depth) / (z1 - z0)] as const)
}

const ringOf = (y: number, outline: readonly Point[], station?: string): Ring => {
  const xs = outline.map((p) => p[0])
  const zs = outline.map((p) => p[1])
  return { y, breadth: Math.max(...xs) - Math.min(...xs), depth: Math.max(...zs) - Math.min(...zs), cz: (Math.max(...zs) + Math.min(...zs)) / 2, outline, station }
}

/**
 * The pelvis as one lofted piece, from the gluteal fold and the crotch up to the lumbosacral joint, one outline per ring:
 * - above the hip joints' level the trunk's own section (the torso levels' curves, with the hips' own values at the hip joints' level and the exponent capped so the hips are
 *   round, not a box) and, behind, the gluteal cleft between the two masses, deepest at the hips and fading into the sacrum;
 * - below it, every outline is carried from the hips' outline into the two thighs' (the union of their sections, inside them, closed by a thin web between them): the buttocks and
 *   the lower belly shrink onto the thighs with no step, the lower front slopes from the pubic mound down to the crotch and the cleft deepens into the perineum. The thigh
 *   piece starts inside this surface (a dome around the hip joint) and comes out of it.
 */
export const pelvisRings = (spec: PelvisSpec): Ring[] => {
  const n = spec.segments
  const hips = spec.trunkAt(0)
  const section = (up: number): Point[] => {
    const w = smooth(up / spec.top)
    const here = spec.trunkAt(up)
    const lerp = (a: number, b: number): number => a + (b - a) * w
    const breadth = lerp(hips.breadth, here.breadth)
    const front = lerp(hips.front, here.front)
    const back = lerp(hips.back, here.back)
    const shape = lerp(Math.min(hips.shape, SHAPE_CAP), here.shape)
    const frontPower = lerp(hips.shape, here.shape)
    const depth = front + back
    const cz = (front - back) / 2
    const cleft = CLEFT_OF_DEPTH * (hips.front + hips.back) * (1 - smooth(up / (CLEFT_FADE_OF_TOP * spec.top)))
    const points = Array.from({ length: n }, (_, k): Point => {
      const a = (k / n) * TAU
      const [x, z] = ringPoint({ y: 0, breadth, depth, shape, frontPower, cz }, a)
      const behind = smooth(-2 * Math.cos(a))
      return [x, z + cleft * behind * Math.exp(-((x / (CLEFT_OF_BREADTH * breadth)) ** 2))]
    })
    return fitted(points, breadth, depth, cz)
  }
  /** The two thighs' outline at the fold as seen from the middle of the pelvis: the farthest point of each section along each ray, and the thin web between the thighs. */
  const lower = ((): Point[] => {
    const t = spec.thighAt(spec.fold)
    const ru = t.rx - INSIDE_THIGH
    const rv = t.rz - INSIDE_THIGH
    const gap = Math.max(0, t.cx - t.rx) + INSIDE_THIGH
    return Array.from({ length: n }, (_, k): Point => {
      const a = (k / n) * TAU
      const s = Math.sin(a)
      const c = Math.cos(a)
      let reach = Math.min(Math.abs(s) < 1e-9 ? Infinity : gap / Math.abs(s), Math.abs(c) < 1e-9 ? Infinity : (WEB_OF_THIGH * t.rz) / Math.abs(c))
      for (const centre of [t.cx, -t.cx]) {
        const A = (s * s) / (ru * ru) + (c * c) / (rv * rv)
        const B = (-2 * centre * s) / (ru * ru)
        const C = (centre * centre) / (ru * ru) - 1
        const disc = B * B - 4 * A * C
        if (disc >= 0) reach = Math.max(reach, (-B + Math.sqrt(disc)) / (2 * A))
      }
      return [reach * s, reach * c]
    })
  })()
  const atHips = section(0)
  const rings: Ring[] = []
  // the thigh is wider than the hips' section at its top: the whole outline widens until its sides reach the thigh's outer edge where the thigh starts (the hip's own bulge), then
  // goes back inside it
  const top = spec.thighAt(spec.thighStart)
  const outerTop = top.cx + top.rx + OVER_THIGH_EDGE
  const outerHips = Math.max(...atHips.map((p) => Math.abs(p[0])))
  const outerLower = Math.max(...lower.map((p) => Math.abs(p[0])))
  const tStart = spec.thighStart / spec.fold
  for (const t of [...DOWN_STEPS].reverse()) {
    // eased at the hips (the buttock's widest part is round), done before the fold: the surface crosses the thigh's at an angle, a crease and not a graze
    const s = smooth(Math.min(1, t / CARRY_SHARE))
    const carried = atHips.map(([xh, zh], k): Point => [xh + (lower[k]![0] - xh) * s, zh + (lower[k]![1] - zh) * s])
    const wanted = t <= tStart ? outerHips + (outerTop - outerHips) * smooth(t / tStart) : outerTop + (outerLower - outerTop) * smooth((t - tStart) / (1 - tStart))
    const widest = Math.max(...carried.map((p) => Math.abs(p[0])))
    rings.push(ringOf(-t * spec.fold, carried.map(([x, z]): Point => [(x * wanted) / widest, z])))
  }
  rings.push(ringOf(0, atHips, 'torso.hips'))
  for (let k = 1; k <= UP_STEPS; k++) rings.push(ringOf((spec.top * k) / UP_STEPS, section((spec.top * k) / UP_STEPS)))
  return rings
}
