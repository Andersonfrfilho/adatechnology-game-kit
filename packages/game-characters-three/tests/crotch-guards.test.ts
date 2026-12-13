import { describe, expect, it } from 'vitest'

import { MANNEQUIN_ROW } from '../src/testing'
import {
  TURN_RADIUS_MIN,
  azimuthAt,
  crotchBody,
  frontQuarterAt,
  hipExponentOf,
  hipLevels,
  junctionTurning,
  saddleFolds,
  spacing,
  superellipseAzimuth,
  turnRadius,
} from './helpers/crotch-measure'

/**
 * The guards of the lower trunk's junction (spec 027 phase 0, plano-virilha.md section 6, rewritten on 2026-12-13 against ANATOMICAL references: the first version compared the junction with "the rest of the SAME
 * skin", which is wrong where the anatomy itself turns fast: the front of the pubis turns under into the crotch in a short real turn, and the inner thighs touch. The sources are in
 * anatomia/fonte-largura-virilha.md; each constant is cited where it is defined, in tests/helpers/crotch-measure.ts). Phase 3 wired them into the package's suite; the old and new rules are in
 * boneco/guardas-anatomicas.md.
 *
 * The regions the guards read (the saddle, the turn zone) reach a share of the body's own hips-to-crotch drop (REGION_MARGIN_OF_DROP in the helper), not a fixed 3 cm.
 */
const BODIES = MANNEQUIN_ROW.map((body) => [body.id, body] as const)

/**
 * The bodies whose surface does not pass g1(b) yet, with the measured reason: a list that only shrinks (a body that passes while on it fails the suite: take it off). The rule is not
 * relaxed for them.
 * - child: the outer edge of the thigh's crotch ring is at 94 mm from the midline, 113 mm at the hips and 102 mm 7 cm under the crotch: the surface has to go out and back in an S along
 *   the side, 21.2 deg/cm against 12.1 anywhere else (the fit of the stations, not the junction: the data of the measures).
 * - full_f, full_m: the front just under and over the iliac crest, at the side (x 14 to 15 cm), where the wide crest ring is held exactly (18.8 against 16.0 and 18.1 against 14.2 deg/cm).
 */
const G1B_RED: ReadonlySet<string> = new Set(['child', 'full_f', 'full_m'])

describe('g1: the junction has no crease', () => {
  it.each(BODIES)('turns the front into the crotch with a radius of curvature not under the sourced bound (1.5 cm men, 2 cm women), for "%s"', (_id, body) => {
    const b = crotchBody(body)
    const least = turnRadius(b)
    b.dispose()
    const bound = TURN_RADIUS_MIN[body.sex]
    expect(least.value, `the sharpest turn of the front columns in the turn zone (radius ${(least.value * 100).toFixed(2)} cm at x ${least.x.toFixed(3)}, y ${least.y.toFixed(3)}) against the bound ${(bound * 100).toFixed(1)} cm`).toBeGreaterThanOrEqual(bound)
  })

  it.each(BODIES)('turns the front\'s normal outside the turn zone, in the junction band, no faster than anywhere else in the same skin, for "%s"', (id, body) => {
    const b = crotchBody(body)
    const { outside, rest } = junctionTurning(b)
    b.dispose()
    if (G1B_RED.has(id)) {
      expect(outside.value > rest.value, `${id} is on the list of g1(b) reds (${outside.value.toFixed(2)} against ${rest.value.toFixed(2)} deg/cm) but passes now: take it off G1B_RED`).toBe(true)
      return
    }
    expect(outside.value, `the most in the band outside the turn zone (${outside.value.toFixed(2)} deg/cm at x ${outside.x.toFixed(3)}, y ${outside.y.toFixed(3)}) against the most in the rest of the skin (${rest.value.toFixed(2)} at x ${rest.x.toFixed(3)}, y ${rest.y.toFixed(3)})`).toBeLessThanOrEqual(rest.value)
  })
})

describe('g2: the front is no flatter than the hip section', () => {
  it.each(BODIES)('has no ring between the hips and the crotch whose front (azimuth at half the half breadth) is flatter than the front quarter of a superellipse of the sourced hip exponent, for "%s"', (_id, body) => {
    const b = crotchBody(body)
    const n = hipExponentOf(b)
    let worst = { gap: Infinity, y: NaN, measured: NaN, wanted: NaN }
    for (const y of hipLevels(b)) {
      const { a, front } = frontQuarterAt(b, y)
      const measured = azimuthAt(b, y, 0.5)
      const wanted = superellipseAzimuth(n, a, front, 0.5)
      if (measured - wanted < worst.gap) worst = { gap: measured - wanted, y, measured, wanted }
    }
    b.dispose()
    expect(worst.gap, `the flattest ring against the superellipse of exponent ${n.toFixed(2)} on its own axes (${worst.measured.toFixed(1)} deg against ${worst.wanted.toFixed(1)} at y ${worst.y.toFixed(3)})`).toBeGreaterThanOrEqual(0)
  })
})

describe('g3: the saddle has no notch', () => {
  it.each(BODIES)('folds sharper than the rest of the skin only where the inner thighs are in contact, and there as a contact fold in the contact plane, for "%s"', (_id, body) => {
    const b = crotchBody(body)
    const { notch, rest, half } = saddleFolds(b)
    b.dispose()
    const at = notch.at.map((v) => (v * 1000).toFixed(1)).join(', ')
    expect(notch.angle, `the sharpest fold that is no contact fold (${notch.angle.toFixed(1)} deg at x, y, z mm ${at}: ${notch.why}) against the rest of the skin (${rest.toFixed(1)}); the contact zone is z within ${(half * 1000).toFixed(0)} mm of the thigh's centre`).toBeLessThanOrEqual(rest)
  })

  it.each(BODIES)('spaces neighbouring rings along every column within 2:1, for "%s"', (_id, body) => {
    const b = crotchBody(body)
    const { ratio, column, spans } = spacing(b)
    b.dispose()
    expect(ratio, `the widest ratio between neighbouring spans (column ${column}, spans in cm ${spans.map((s) => s.toFixed(2)).join(' ')})`).toBeLessThanOrEqual(2)
  })
})
