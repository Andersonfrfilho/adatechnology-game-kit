import { describe, expect, it } from 'vitest'

import { HEIGHTS_BY_TYPE_METRES, HEIGHT_RANGE_METRES, lengthRuler } from '../src/index'
import type { LengthLandmark } from '../src/index'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import type { Sex } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } from '../src/skeleton/skeleton'
import type { PosedSkeleton, Skeleton } from '../src/skeleton/skeleton'

/**
 * Guard `skeleton-catalogue` (spec 027 T1.1): every body the catalogue can ask for builds in the new skeleton, whose stature is the declared height, and the proportions
 * read off the NEW skeleton's joints (the same measures and cited rulers as `body-proportions`, 5% beyond the span) have zero failures. Bodies: each body type's height, the
 * edges of the height range, the heights of the people catalogue (`game-characters-people` ages.json: child 0.94-1.26, young 1.75-1.80, adult 1.75-1.93, elder 1.62-1.80)
 * and a sweep, x both sexes x the four age groups x the six builds the people catalogue uses. Children have no ruler (T0.1: no open table by age): they are checked for stature
 * only. `BODY_GUARD_TABLE=1` prints the table.
 */
const TOLERANCE = 0.05
const BUILDS = [0.68, 0.76, 0.88, 1, 1.12, 1.18] as const
const SEXES: readonly Sex[] = ['male', 'female']
const AGE_GROUPS = [
  { id: 'child', years: 8 },
  { id: 'young', years: 22 },
  { id: 'adult', years: 35 },
  { id: 'elder', years: 70 },
] as const
const heights = (): number[] => {
  const out = new Set<number>([...Object.values(HEIGHTS_BY_TYPE_METRES), HEIGHT_RANGE_METRES.min, HEIGHT_RANGE_METRES.max, 0.94, 1.26, 1.62, 1.75, 1.8, 1.93])
  for (let h = 1; h <= 2.5; h += 0.25) out.add(Math.round(h * 100) / 100)
  return [...out].sort((a, b) => a - b)
}

const pos = (sk: Skeleton, out: PosedSkeleton, id: string, axis: 0 | 1 | 2, array: Float64Array = out.position): number => array[sk.index.get(id)! * 3 + axis]!
const dist = (sk: Skeleton, out: PosedSkeleton, a: string, b: string): number =>
  Math.hypot(pos(sk, out, a, 0) - pos(sk, out, b, 0), pos(sk, out, a, 1) - pos(sk, out, b, 1), pos(sk, out, a, 2) - pos(sk, out, b, 2))

type Measure = { readonly id: string; readonly landmark: LengthLandmark; readonly of: (sk: Skeleton, out: PosedSkeleton) => number; readonly note?: string }
const MEASURES: readonly Measure[] = [
  { id: 'upperArm', landmark: 'joint-centre', of: (sk, out) => Math.max(dist(sk, out, 'shoulderL', 'elbowL'), dist(sk, out, 'shoulderR', 'elbowR')) },
  { id: 'forearm', landmark: 'joint-centre', of: (sk, out) => Math.max(dist(sk, out, 'elbowL', 'wristL'), dist(sk, out, 'elbowR', 'wristR')) },
  { id: 'thigh', landmark: 'joint-centre', of: (sk, out) => Math.max(dist(sk, out, 'hipL', 'kneeL'), dist(sk, out, 'hipR', 'kneeR')) },
  { id: 'shank', landmark: 'joint-centre', of: (sk, out) => Math.max(dist(sk, out, 'kneeL', 'ankleL'), dist(sk, out, 'kneeR', 'ankleR')) },
  { id: 'shoulderHeight', landmark: 'surface', of: (sk) => sk.measures.shoulderHeight, note: 'the acromion of the measures: the shoulder joint hangs under it (pinned in skeleton-measures)' },
  { id: 'hipHeight', landmark: 'surface', of: (sk, out) => pos(sk, out, 'hipL', 1), note: 'joint centre against the trochanter' },
  { id: 'biacromialBreadth', landmark: 'surface', of: (sk) => sk.measures.biacromial, note: 'the acromion-to-acromion breadth of the measures (a bone breadth, the shoulder joints sit inside it: `shoulderJointSpacing`, guarded in skeleton-defects), against its ruler, not the bideltoid one' },
  { id: 'headHeight', landmark: 'surface', of: (sk, out) => pos(sk, out, 'head', 1, out.end) - pos(sk, out, 'jaw', 1, out.end), note: 'vertex to chin, the head tip against the jaw tip' },
]

type Row = { readonly body: string; readonly segment: string; readonly fraction: number; readonly off: number }

const run = (): { rows: Row[]; stature: { body: string; error: number; floor: number }[]; table: string[]; children: number } => {
  const rows: Row[] = []
  const stature: { body: string; error: number; floor: number }[] = []
  const table: string[] = []
  let children = 0
  for (const height of heights()) {
    for (const sex of SEXES) {
      for (const group of AGE_GROUPS) {
        for (const build of BUILDS) {
          const sk = buildSkeleton(bodyMeasuresOf({ stature: height, sex, age: group.years, build }))
          const out = createPosedSkeleton(sk)
          poseSkeleton(sk, createPose(sk), out)
          const body = `h${height}/${sex}/${group.id}/b${build}`
          stature.push({ body, error: Math.abs(pos(sk, out, 'head', 1, out.end) - height), floor: Math.abs(pos(sk, out, 'toesL', 1, out.end)) })
          if (group.years < 18) {
            children++
            continue
          }
          for (const measure of MEASURES) {
            const ruler = lengthRuler(measure.id, measure.landmark)
            if (!ruler) continue
            const fraction = measure.of(sk, out) / height
            const low = ruler.min * (1 - TOLERANCE)
            const high = ruler.max * (1 + TOLERANCE)
            const off = fraction < low ? fraction / low - 1 : fraction > high ? fraction / high - 1 : 0
            rows.push({ body, segment: measure.id, fraction, off })
            if (height === 1.8 && build === 1 && group.id === 'adult') table.push(`${measure.id} (${measure.landmark}) | ${sex} | ${fraction.toFixed(4)} | ${(ruler.min * (1 - TOLERANCE)).toFixed(4)}-${(ruler.max * (1 + TOLERANCE)).toFixed(4)}${measure.note ? ` | ${measure.note}` : ''}`)
          }
        }
      }
    }
  }
  return { rows, stature, table, children }
}

describe('skeleton-catalogue (spec 027 T1.1)', () => {
  it('has a cited ruler for every measure it checks', () => {
    for (const measure of MEASURES) expect(lengthRuler(measure.id, measure.landmark), measure.id).toBeDefined()
  })

  it('builds every body of the catalogue at its declared stature, feet on the floor, and has zero proportion failures on the cited rulers', () => {
    const { rows, stature, table, children } = run()
    const failing = rows.filter((row) => row.off !== 0)
    if (process.env.BODY_GUARD_TABLE === '1') {
      const lines = ['segment | sex | fraction at h1.80/b1/adult | cited span (+-5%) | note', ...table]
      lines.push(`bodies built ${stature.length} (${children} children, stature only); adult pairs checked ${rows.length}; failing ${failing.length}`)
      lines.push(`worst stature error ${Math.max(...stature.map((s) => s.error)).toExponential(2)} m; worst floor error ${Math.max(...stature.map((s) => s.floor)).toExponential(2)} m`)
      process.stdout.write(`${lines.join('\n')}\n`)
    }
    expect(stature.length).toBeGreaterThan(500)
    expect(stature.filter((s) => s.error > 0.001 || s.floor > 0.001).map((s) => s.body)).toEqual([])
    expect(failing.slice(0, 5).map((row) => `${row.body} ${row.segment} ${row.fraction.toFixed(4)} off ${row.off.toFixed(3)}`)).toEqual([])
  })
})
