import { HEIGHTS_BY_TYPE_METRES, HEIGHT_RANGE_METRES } from '../../src/index'
import { SHAPE_RANGE, type Sex } from '../../src/skeleton/measures'

/** What a body must show for the section guards (spec 027 Fase 0): the numbers the skin draws from, read off the measures (or off the old fields, for the negative control). */
export type GuardLevel = { readonly id: string; readonly breadth: number; readonly depth: number; readonly girth: number; readonly shape: number; readonly caliperBreadth?: number; readonly front?: number; readonly back?: number }
export type GuardProbe = {
  readonly torso: readonly GuardLevel[]
  readonly chestBreadth: number
  readonly bideltoid: number
  readonly biacromial: number
  readonly hipJointSpacing: number
  readonly thighCrotchBreadth: number
  /** The thigh's section at the crotch and the hips' (the lower trunk just above): the two thighs side by side fit the hips' breadth, one thigh the depth just above the crotch. */
  readonly thighCrotchDepth: number
  readonly hipsBreadth: number
  readonly hipsDepth: number
  /** Joint breadth and the narrowest limb breadth where it sits; `undefined` when the measures have no number for it. */
  readonly joints: readonly { readonly id: string; readonly breadth: number | undefined; readonly limit: number }[]
}

/** Perimeter of the superellipse `|2x/breadth|^shape + |2y/depth|^shape = 1`, by a fine polyline of the quarter (independent of the one in `measures.ts`). */
export const shapePerimeter = (breadth: number, depth: number, shape: number): number => {
  const a = breadth / 2
  const b = depth / 2
  const steps = 4000
  let length = 0
  let px = a
  let py = 0
  for (let i = 1; i <= steps; i++) {
    const t = (Math.PI / 2) * (i / steps)
    // sample by the angle of the point on the curve, so the corners of a boxy shape get as many points as the flats
    const c = Math.cos(t)
    const s = Math.sin(t)
    const r = (Math.abs(c / a) ** shape + Math.abs(s / b) ** shape) ** (-1 / shape)
    const x = r * c
    const y = r * s
    length += Math.hypot(x - px, y - py)
    px = x
    py = y
  }
  return 4 * length
}

/** The failed rules of one body, each named; empty when the body passes. */
export const guardFailures = (p: GuardProbe): string[] => {
  const out: string[] = []
  for (const level of p.torso) {
    if (level.depth > level.breadth) out.push(`depth<=breadth ${level.id}`)
    if (level.depth / level.breadth < 0.35) out.push(`depth/breadth>=0.35 ${level.id}`)
    // a torso level has a front and a back depth from the spine line: its perimeter is half the front superellipse plus half the back one
    const perimeter = level.front !== undefined && level.back !== undefined
      ? 0.5 * shapePerimeter(level.breadth, 2 * level.front, level.shape) + 0.5 * shapePerimeter(level.breadth, 2 * level.back, level.shape)
      : shapePerimeter(level.breadth, level.depth, level.shape)
    if (Math.abs(level.girth / perimeter - 1) > 0.01) out.push(`girth=perimeter of the section shape ${level.id}`)
    if (level.front !== undefined && level.back !== undefined && (Math.abs(level.front + level.back - level.depth) > 1e-12 || level.front <= 0 || level.back <= 0)) out.push(`front+back=depth ${level.id}`)
    if (level.shape < SHAPE_RANGE.min - 1e-9 || level.shape > SHAPE_RANGE.max + 1e-9) out.push(`shape exponent in ${SHAPE_RANGE.min}..${SHAPE_RANGE.max} ${level.id}`)
    if (level.caliperBreadth !== undefined && level.breadth < level.caliperBreadth - 1e-9) out.push(`surface breadth>=caliper breadth ${level.id}`)
  }
  if (p.chestBreadth > p.bideltoid) out.push('chest<=bideltoid')
  if (p.bideltoid < p.biacromial) out.push('bideltoid>=biacromial')
  // no cap at the hip joint spacing: the femoral shaft at the crotch lies about 4 cm lateral to the femoral head (anatomia/fonte-vao-coxas.md section 3, recommendation 3), the two thighs fill the hips
  if (2 * p.thighCrotchBreadth > p.hipsBreadth + 1e-9) out.push('two thighs at the crotch<=hips breadth')
  // the lower trunk rounds in under the hips (the buttock towards the gluteal fold) to about 0.95 of their depth at the crotch: one thigh is never deeper than that
  if (p.thighCrotchDepth > 0.95 * p.hipsDepth + 1e-9) out.push('thigh crotch depth<=0.95 hips depth')
  for (const joint of p.joints) if (joint.breadth === undefined || joint.breadth > joint.limit + 1e-9) out.push(`joint<=limb ${joint.id}`)
  return out
}

export const SEXES: readonly Sex[] = ['male', 'female']
export const AGE_GROUPS = [
  { id: 'child', years: 8 },
  { id: 'young', years: 22 },
  { id: 'adult', years: 35 },
  { id: 'elder', years: 70 },
] as const
export const BUILDS = [0.68, 0.76, 0.88, 1, 1.12, 1.18, 1.35] as const
export const MUSCULARITIES = ['weak', 'medium', 'strong'] as const

/** The statures the catalogue can ask for: each body type, the edges of the height range, the people catalogue heights and a sweep. */
export const sweepStatures = (): number[] => {
  const out = new Set<number>([...Object.values(HEIGHTS_BY_TYPE_METRES), HEIGHT_RANGE_METRES.min, HEIGHT_RANGE_METRES.max, 0.94, 1.26, 1.62, 1.75, 1.8, 1.93])
  for (let h = 1; h <= 2.5; h += 0.25) out.add(Math.round(h * 100) / 100)
  return [...out].sort((a, b) => a - b)
}
