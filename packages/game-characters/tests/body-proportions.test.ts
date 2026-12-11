import { describe, expect, it } from 'vitest'

import { GUIDE, HEIGHTS_BY_TYPE_METRES, HEIGHT_RANGE_METRES, createRig, lengthRuler } from '../src/index'
import type { LengthLandmark, Rig } from '../src/index'

/**
 * Guard `body-proportions` (spec 027 T0.2), pure model. Every body the kit can make (each body type's own height, the edges of the height range, a sweep between them,
 * every lateral build the people catalogue uses) against the cited table (`data/anthropometry.json`), per segment, with 5% beyond the span of the cited numbers.
 * A ratchet: `FAILING_CEILING` is today's count and may only fall. `BODY_GUARD_TABLE=1` prints the table.
 */
const TOLERANCE = 0.05
/** Today's count of (body, segment) pairs outside the table; lower it when a fix lands, never raise it. */
const FAILING_CEILING = 448

const BUILDS = [0.68, 0.76, 0.88, 1, 1.12, 1.18] as const
const sweep = (): number[] => {
  const out = new Set<number>([...Object.values(HEIGHTS_BY_TYPE_METRES), HEIGHT_RANGE_METRES.min, HEIGHT_RANGE_METRES.max, 0.94, 1.26, 1.62, 1.75, 1.93])
  for (let h = 1; h <= 2.5; h += 0.25) out.add(Math.round(h * 100) / 100)
  return [...out].sort((a, b) => a - b)
}

type Measure = { readonly id: string; readonly landmark: LengthLandmark; readonly of: (rig: Rig) => number; readonly note?: string }
const dist = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)
const both = (rig: Rig, from: 'shoulder' | 'elbow' | 'hip' | 'knee', to: 'elbow' | 'wrist' | 'knee' | 'ankle'): number =>
  Math.max(...(['L', 'R'] as const).map((side) => dist(rig.joints[`${from}${side}` as keyof Rig['joints']], rig.joints[`${to}${side}` as keyof Rig['joints']])))

const MEASURES: readonly Measure[] = [
  { id: 'upperArm', landmark: 'joint-centre', of: (rig) => both(rig, 'shoulder', 'elbow') },
  { id: 'forearm', landmark: 'joint-centre', of: (rig) => both(rig, 'elbow', 'wrist') },
  { id: 'thigh', landmark: 'joint-centre', of: (rig) => both(rig, 'hip', 'knee') },
  { id: 'shank', landmark: 'joint-centre', of: (rig) => both(rig, 'knee', 'ankle') },
  { id: 'shoulderHeight', landmark: 'surface', of: (rig) => rig.joints.shoulderL[1], note: 'joint centre against the acromion' },
  { id: 'hipHeight', landmark: 'surface', of: (rig) => rig.joints.hipL[1], note: 'joint centre against the trochanter' },
  { id: 'shoulderBreadth', landmark: 'surface', of: (rig) => rig.joints.shoulderL[0] - rig.joints.shoulderR[0], note: 'joint centres against the bideltoid width' },
  { id: 'headHeight', landmark: 'surface', of: (rig) => 2 * GUIDE.segmentRadius.head * (rig.height / GUIDE.heightMetres), note: 'the hit sphere diameter against vertex to chin' },
]

type Row = { readonly body: string; readonly segment: string; readonly fraction: number; readonly low: number; readonly high: number; readonly off: number }

const measureAll = (): { rows: Row[]; total: number; failing: Row[] } => {
  const rows: Row[] = []
  for (const height of sweep()) {
    for (const build of BUILDS) {
      const rig = createRig({ body: GUIDE, height, build })
      for (const measure of MEASURES) {
        const ruler = lengthRuler(measure.id, measure.landmark)
        if (!ruler) continue
        const fraction = measure.of(rig) / height
        const low = ruler.min * (1 - TOLERANCE)
        const high = ruler.max * (1 + TOLERANCE)
        const off = fraction < low ? fraction / low - 1 : fraction > high ? fraction / high - 1 : 0
        rows.push({ body: `h${height}/b${build}`, segment: measure.id, fraction, low, high, off })
      }
    }
  }
  return { rows, total: rows.length, failing: rows.filter((row) => row.off !== 0) }
}

describe('body-proportions, pure model (spec 027 T0.2)', () => {
  it('has a cited ruler for every measure it checks', () => {
    for (const measure of MEASURES) expect(lengthRuler(measure.id, measure.landmark), measure.id).toBeDefined()
  })

  it(`keeps the bodies outside the cited table at or under ${FAILING_CEILING}`, () => {
    const { rows, total, failing } = measureAll()
    if (process.env.BODY_GUARD_TABLE === '1') {
      const lines = ['segment | fraction at h1.80/b1 | cited span (+-5%) | pairs failing / total']
      for (const measure of MEASURES) {
        const mine = rows.filter((row) => row.segment === measure.id)
        const at = mine.find((row) => row.body === 'h1.8/b1')
        lines.push(`${measure.id} (${measure.landmark}) | ${at?.fraction.toFixed(4)} | ${at?.low.toFixed(4)}-${at?.high.toFixed(4)} | ${mine.filter((row) => row.off !== 0).length}/${mine.length}${measure.note ? ` | ${measure.note}` : ''}`)
      }
      lines.push(`TOTAL failing ${failing.length}/${total}`)
      process.stdout.write(`${lines.join('\n')}\n`)
    }
    expect(failing.length, `lower FAILING_CEILING to ${failing.length} when this falls`).toBeLessThanOrEqual(FAILING_CEILING)
  })
})
