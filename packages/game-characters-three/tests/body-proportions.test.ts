import { lengthRuler } from '@adatechnology/game-characters'
import type { LengthLandmark } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { bodyCases, drawnJoints, drawnSegments, drawnStature, toRest, verticesOf } from './support/body-probe'
import type { Joints, RestRig } from './support/body-probe'

/**
 * Guard `body-proportions` (spec 027 T0.2), drawn body. Every body the catalogue can make (people by profession and by age group and sex, every undead type, the player),
 * built with the constructor's own height and build (pipeline B), in the rest pose, against the cited table of `data/anthropometry.json`: each segment as a fraction of the drawn
 * stature, 5% beyond the span of the cited numbers. A ratchet: `FAILING_CEILING` is today's count and may only fall. `BODY_GUARD_TABLE=1` prints the table.
 */
const TOLERANCE = 0.05
/** Today's count of (body, segment) pairs outside the table; lower it when a fix lands, never raise it. */
const FAILING_CEILING = 247

type Measure = { readonly id: string; readonly landmark: LengthLandmark; readonly of: (j: Joints, rig: RestRig) => number }
const pairMax = (j: Joints, from: 'shoulder' | 'elbow' | 'hip' | 'knee', to: 'elbow' | 'wrist' | 'knee' | 'ankle'): number =>
  Math.max(j[`${from}L` as keyof Joints].distanceTo(j[`${to}L` as keyof Joints]), j[`${from}R` as keyof Joints].distanceTo(j[`${to}R` as keyof Joints]))
const headHeight = (rig: RestRig): number => {
  const segments = drawnSegments(rig)
  const box = new THREE.Box3().setFromPoints(verticesOf([...(segments.head ?? []), ...(segments.jaw ?? [])]))
  return box.max.y - box.min.y
}

const MEASURES: readonly Measure[] = [
  { id: 'upperArm', landmark: 'joint-centre', of: (j) => pairMax(j, 'shoulder', 'elbow') },
  { id: 'forearm', landmark: 'joint-centre', of: (j) => pairMax(j, 'elbow', 'wrist') },
  { id: 'thigh', landmark: 'joint-centre', of: (j) => pairMax(j, 'hip', 'knee') },
  { id: 'shank', landmark: 'joint-centre', of: (j) => pairMax(j, 'knee', 'ankle') },
  { id: 'shoulderHeight', landmark: 'surface', of: (j) => j.shoulderL.y },
  { id: 'hipHeight', landmark: 'surface', of: (j) => j.hipL.y },
  { id: 'shoulderBreadth', landmark: 'surface', of: (j) => j.shoulderL.x - j.shoulderR.x },
  { id: 'headHeight', landmark: 'surface', of: (_j, rig) => headHeight(rig) },
]

type Row = { readonly body: string; readonly segment: string; readonly fraction: number; readonly low: number; readonly high: number; readonly off: number }

const measureAll = (): { rows: Row[]; failing: Row[] } => {
  const rows: Row[] = []
  for (const bodyCase of bodyCases()) {
    const rig = bodyCase.make('B')
    toRest(rig)
    const joints = drawnJoints(rig)
    const stature = drawnStature(rig)
    for (const measure of MEASURES) {
      const ruler = lengthRuler(measure.id, measure.landmark)
      if (!ruler) continue
      const fraction = measure.of(joints, rig) / stature
      const low = ruler.min * (1 - TOLERANCE)
      const high = ruler.max * (1 + TOLERANCE)
      rows.push({ body: bodyCase.id, segment: measure.id, fraction, low, high, off: fraction < low ? fraction / low - 1 : fraction > high ? fraction / high - 1 : 0 })
    }
  }
  return { rows, failing: rows.filter((row) => row.off !== 0) }
}

describe('body-proportions, drawn body (spec 027 T0.2)', () => {
  it(`keeps the drawn bodies outside the cited table at or under ${FAILING_CEILING}`, () => {
    const { rows, failing } = measureAll()
    if (process.env.BODY_GUARD_TABLE === '1') {
      const lines = ['segment | cited span (+-5%) | pairs failing / total | worst (body, fraction, off by)']
      for (const measure of MEASURES) {
        const mine = rows.filter((row) => row.segment === measure.id)
        const worst = [...mine].sort((a, b) => Math.abs(b.off) - Math.abs(a.off))[0]!
        lines.push(`${measure.id} | ${worst.low.toFixed(4)}-${worst.high.toFixed(4)} | ${mine.filter((row) => row.off !== 0).length}/${mine.length} | ${worst.body} ${worst.fraction.toFixed(4)} ${(worst.off * 100).toFixed(1)}%`)
      }
      const worst3 = [...failing].sort((a, b) => Math.abs(b.off) - Math.abs(a.off)).slice(0, 3).map((row) => `${row.body}/${row.segment} ${(row.off * 100).toFixed(1)}%`)
      lines.push(`TOTAL failing ${failing.length}/${rows.length}; worst three: ${worst3.join('; ')}`)
      process.stdout.write(`${lines.join('\n')}\n`)
    }
    expect(rows.length).toBeGreaterThan(0)
    expect(failing.length, `lower FAILING_CEILING to ${failing.length} when this falls`).toBeLessThanOrEqual(FAILING_CEILING)
  })
})
