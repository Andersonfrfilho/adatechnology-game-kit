import { ANTHROPOMETRY_REFERENCE } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_ROW } from './helpers/mannequin-row'
import {
  FOLD_BELOW_CROTCH,
  FOLD_TOLERANCE,
  TURN_RADIUS_MIN,
  azimuthAt,
  crotchBandTurning,
  crotchBody,
  foldRadiusOnSurface,
  frontQuarterAt,
  glutealFold,
  hipExponentOf,
  hipLevels,
  hipSideRadius,
  hipSideRadiusMin,
  junctionTurningOnSurface,
  spacing,
  superellipseAzimuth,
  turnRadiusOnSurface,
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
 * g1 and g3a read the SURFACE of the skin, not its mesh (boneco/medida-guardas.md, 2026-12-13): the limit of Catmull-Clark of the skin's quads, subdivided twice (edge about 2.5 mm) with each vertex
 * at its limit position and normal (`limitSurfaceOf`, `catmullClarkLimit` of game-shapes), cut by true planes. The first versions read a grid column over a 7.5 mm arc (shorter than the 9 to 10 mm
 * edge of the grid, and across the one vertex of valence 6 that turns 35 to 67 degrees whatever the body does) and the dihedral of one edge (which halves with every subdivision of the same
 * shape): they measured the mesh, so a body could pass or fail by how it was cut into quads.
 *
 * The window of g1(a) and g3a is 7.5 mm of arc either side, half the sourced radius (1.5 cm), and not the 15 mm that matches the source's scale. On purpose: 15 mm alone reproves the construction
 * before the new lower trunk (3be2c34b4: the slit and the bar between the thighs) in 5 bodies of 9 (the men's floor of 1.5 cm passes there with 1.55 to 1.68), 7.5 mm in 9 of 9 (1.01 to 1.17
 * cm there), and on this surface, where the spacing is 2.5 mm, 7.5 mm is no longer shorter than an edge: a kink one cell wide reads as the sharp turn it is.
 */
describe('g1: the junction has no crease', () => {
  it.each(BODIES)('turns the front into the crotch with a radius of curvature not under the sourced bound (1.5 cm men, 2 cm women) on the true sections of the surface, for "%s"', (_id, body) => {
    const b = crotchBody(body)
    const least = turnRadiusOnSurface(b)
    b.dispose()
    const bound = TURN_RADIUS_MIN[body.sex]
    expect(least.value, `the sharpest turn of the front on the sagittal and thigh planes in the turn zone (radius ${(least.value * 100).toFixed(2)} cm at x ${least.x.toFixed(3)}, y ${least.y.toFixed(3)}) against the bound ${(bound * 100).toFixed(1)} cm`).toBeGreaterThanOrEqual(bound)
  })

  // the floor is the thigh's own section radius from ANSUR II thighcircumference (helper `thighRadiusOf`, fonte-vao-coxas.md section 2), not the S of a declared taper (auditoria-guardas.md note 4)
  it.each(BODIES)('narrows the side of the hip into the thigh no sharper than the thigh\'s own section (sourced thigh girth), on the frontal outline of the surface, for "%s"', (id, body) => {
    const b = crotchBody(body)
    const least = hipSideRadius(b)
    const bound = hipSideRadiusMin(b, body.stature)
    b.dispose()
    expect(least.value, `${id}: the sharpest turn of the hip's side between 5 cm under the crotch and the hips (radius ${(least.value * 100).toFixed(2)} cm at x ${least.x.toFixed(3)}, y ${least.y.toFixed(3)}) against ${(bound * 100).toFixed(2)} cm`).toBeGreaterThanOrEqual(bound)
  })

  // only convex horizontal ridges count: the inguinal groove (concave, oblique to almost horizontal) is anatomy (StatPearls NBK542321; auditoria-guardas.md note 2)
  it.each(BODIES)('raises no convex horizontal ridge outside the turn zone, between the crotch ring\'s band and the crest\'s window (the side of the hip and the inguinal region), sharper than the normal turns anywhere else in the same skin, on the surface, for "%s"', (id, body) => {
    const b = crotchBody(body)
    const { outside, rest } = junctionTurningOnSurface(b)
    b.dispose()
    expect(outside.value, `${id}: the sharpest convex horizontal ridge between the crotch ring's band and the crest's window outside the turn zone (${outside.value.toFixed(2)} deg/cm at x ${outside.x.toFixed(3)}, y ${outside.y.toFixed(3)}) against the most in the rest of the skin (${rest.value.toFixed(2)} at x ${rest.x.toFixed(3)}, y ${rest.y.toFixed(3)})`).toBeLessThanOrEqual(rest.value)
  })

  // the bound is the curvature of the thigh's own section from ANSUR II thighcircumference (helper `thighRadiusOf`, fonte-vao-coxas.md section 2; auditoria-guardas.md note 1)
  it.each(BODIES)('draws no horizontal line across the height of the thigh\'s crotch ring, on its front half outside the turn zone (the back is the gluteal fold\'s), sharper than the thigh\'s own section, on the surface, for "%s"', (id, body) => {
    const b = crotchBody(body)
    const { across, bound } = crotchBandTurning(b, body.stature)
    b.dispose()
    expect(across.value, `${id}: the sharpest horizontal line within 12 mm of the crotch ring on the front half (${across.value.toFixed(2)} deg/cm vertical curvature at x ${across.x.toFixed(3)}, y ${across.y.toFixed(3)}) against the thigh's own section (${bound.toFixed(2)} deg/cm)`).toBeLessThanOrEqual(bound)
  })

  it.each(BODIES)('dents the back of the thigh in the gluteal fold where the source has it under the crotch, on the surface, for "%s"', (id, body) => {
    const b = crotchBody(body)
    const fold = glutealFold(b)
    const wanted = b.crotchY - (FOLD_BELOW_CROTCH[body.sex] * body.stature * 1000) / ANTHROPOMETRY_REFERENCE.body.referenceStatureMm[body.sex]
    b.dispose()
    expect(Math.abs(fold.y - wanted), `${id}: the fold's deepest dent ${((fold.y - b.crotchY) * 1000).toFixed(0)} mm from the crotch against ${((wanted - b.crotchY) * 1000).toFixed(0)} mm (Hsiao 2003)`).toBeLessThanOrEqual(FOLD_TOLERANCE)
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
  it.each(BODIES)('bends no sharper than the sourced radius (1.5 cm men, 2 cm women) in the saddle but as a contact fold in the contact plane, on the horizontal sections of the surface, for "%s"', (_id, body) => {
    const b = crotchBody(body)
    const least = foldRadiusOnSurface(b)
    b.dispose()
    const bound = TURN_RADIUS_MIN[body.sex]
    expect(least.value, `the sharpest bend that is no contact fold (radius ${(least.value * 100).toFixed(2)} cm at x ${least.x.toFixed(3)}, y ${least.y.toFixed(3)}) against the bound ${(bound * 100).toFixed(1)} cm`).toBeGreaterThanOrEqual(bound)
  })

  it.each(BODIES)('spaces neighbouring rings along every column within 2:1, for "%s"', (_id, body) => {
    const b = crotchBody(body)
    const { ratio, column, spans } = spacing(b)
    b.dispose()
    expect(ratio, `the widest ratio between neighbouring spans (column ${column}, spans in cm ${spans.map((s) => s.toFixed(2)).join(' ')})`).toBeLessThanOrEqual(2)
  })
})
