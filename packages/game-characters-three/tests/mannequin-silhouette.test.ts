import { ANTHROPOMETRY_REFERENCE, skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_ROW } from './helpers/mannequin-row'
import { OUTLINE_STEP, bodyOutline, turningPoints } from './helpers/silhouette-outline'
import type { BodyOutline, Extremum } from './helpers/silhouette-outline'

/**
 * The outline of the body from the chest to the knee (spec 027, owner point of 2026-12-14: seen from the front or back the side of the body went in and out several times from the ribs
 * to the knee, an S down the child's hip and thigh and a zigzag on both sides of the full bodies' belly and hips; boneco/silhueta/estacoes.md).
 *
 * What anatomy allows, seen from the FRONT (the half breadth on one side, top to bottom):
 * - from the chest (the nipple line) down to the hips, at most ONE narrowing (the waist) and then the hips: the body-shape classes of the SizeUSA scans (FFIT, Simmons, Istook and Devarajan
 *   2004, J Textile Apparel Technol Manag 4(1); applied to the SizeUSA women by Lee, Istook, Nam and Park 2007, Int J Consumer Studies 31:611) are all read from the bust, waist, high hip and
 *   hip girths, and none of them has a second waist or a bulge between the waist and the hip; the apple (oval) and rectangle classes have no narrowing at all;
 * - from the hips down to the knee, no widening: the sourced hip breadth is the widest of the lower body standing (ANSUR II hipbreadth, "widest over the trochanters and tissue") and the
 *   thigh tapers from the gluteal furrow to the knee (ANSUR II thighcircumference > lowerthighcircumference).
 * - the one exception the sources make: muscle. The strong step puts the survey's muscle on the thigh girth (ANSUR II strong proxy, thighCirc x 1.09 men, 1.10 women) and none on the hip
 *   breadth, which that group's data could not tell from fat (anthropometry.json body.muscle): the widest under the hips may stand out of the hips by the muscle's share of the mid thigh's
 *   half breadth (the vastus lateralis).
 * So the profile has at most one maximum (the hips; or none, an apple whose belly is as broad) and at most one minimum (the waist), the minimum above the maximum.
 * The one narrowing is no deeper than the sourced skin measures put it: the outline never goes narrower than the narrowest SKIN breadth the survey reads between the chest and the hips.
 *
 * Seen from the SIDE: the back has the lumbar curve (one minimum) and the buttock (one maximum); the front the belly and the front of the thigh under the groin (at most two maxima, the
 * bust being the chest level itself, and the epigastrium and the groin between them).
 *
 * TOLERANCE: a turn or a miss under 1.5 mm a side is not counted. Declared: 3 mm of breadth, under the 4 mm ISO 20685-1:2018 allows a body scanner for a breadth against the
 * tape (Table 1, from memory, not opened): a wiggle under it is below what any survey of real bodies can tell. The heights are read every 2 mm on the limit surface of the lower trunk
 * (the skin the player sees) and on the thoracic piece's loft above it, at rest.
 */
const TOLERANCE = 0.0015

type Check = { readonly frontal: Extremum[]; readonly notch: number | undefined; readonly floor: number; /** The widest under the hips level, against the hips' half breadth. */ readonly under: number; readonly hips: number }

/**
 * The frontal checks of a profile (half breadths top to bottom at `ys`): its turning points, how deep its narrowing goes against the narrowest sourced skin half breadth, and the widest it
 * gets under the hips level (a profile that rises past the hips to a widest point at the mid thigh has one maximum too, but at the wrong place).
 */
const frontalCheck = (ys: readonly number[], half: readonly number[], m: pure.BodyMeasures): Check => {
  const frontal = turningPoints(ys, half, TOLERANCE)
  const min = frontal.find((e) => e.kind === 'min')
  const hips = m.sections.torso.hips
  const under = Math.max(...half.filter((_, i) => ys[i]! < hips.height))
  return { frontal, notch: min?.value, floor: Math.min(...skinOf(m).map((s) => s.half)) - TOLERANCE, under, hips: hips.breadth / 2 + standsOutOf(m) }
}

/** How far the strong thigh's muscle may stand out of the outline the other steps keep: its share of the mid thigh's half breadth. */
const standsOutOf = (m: pure.BodyMeasures): number => {
  // the strong step is 1 on the survey's strong/normal ratio (estimates.json sections.muscularity); the other steps add no muscle beyond the medium body's
  const muscle = m.muscularity === 'strong' ? (ANTHROPOMETRY_REFERENCE.body.muscle[m.sex].thighCirc ?? 1) : 1
  return (m.sections.thigh.mid.breadth / 2 / Math.cos((m.legRestAbduction * Math.PI) / 180)) * (1 - 1 / muscle)
}

/**
 * The thigh seen from the front: the hips level (the trochanters, the widest), the gluteal furrow (the crotch, where the sourced thigh girth is taken), the mid thigh station and the
 * knee station (`thigh.distal`, the lower thigh girth just above the knee) on the leg's axis, at the stance angle.
 */
const thighLevels = (m: pure.BodyMeasures): { readonly hips: number; readonly crotch: number; readonly mid: number; readonly knee: number } => {
  const cos = Math.cos((m.legRestAbduction * Math.PI) / 180)
  const { mid, distal } = m.sections.thigh
  return { hips: m.sections.torso.hips.height, crotch: m.crotchHeight, mid: m.hipHeight - mid.at * m.thigh * cos, knee: m.hipHeight - distal.at * m.thigh * cos }
}

type Taper = { /** The most the outline widens again going down from its widest under the hips level to the knee station. */ readonly rise: number; /** How far the outline stands out at the mid thigh station of the straight line from the gluteal furrow to the knee station, less the strong muscle's share. */ readonly over: number }

/**
 * The thigh's taper (half breadths top to bottom at `ys`): from the trochanters the thigh only narrows to the knee, and it narrows ALONG its length, not first held as broad as the hips to
 * the mid thigh and then all at once: the mid thigh (the sourced mid-thigh girth, 0.897 of the furrow's, on its own section) is no broader than the line from the furrow to the knee
 * station gives it, but by the strong step's muscle (the vastus lateralis). Before (d43312898) the mid thigh was held at the hips' breadth, so the leg ran vertical from the hips to the
 * mid thigh and the legs read as blocks (boneco/silhueta/LEIA.md, rodada 2).
 */
const taperCheck = (ys: readonly number[], half: readonly number[], m: pure.BodyMeasures): Taper => {
  const level = thighLevels(m)
  const at = (y: number): number => half[ys.reduce((best, v, i) => (Math.abs(v - y) < Math.abs(ys[best]! - y) ? i : best), 0)]!
  // from the widest under the hips level (where it is, and how wide, is the frontal check's: no wider than the hips but by the strong muscle) down to the knee station
  const under = ys.map((y, i) => i).filter((i) => ys[i]! <= level.hips && ys[i]! >= level.knee)
  const widest = under.reduce((a, i) => (half[i]! > half[a]! ? i : a), under[0]!)
  let rise = -Infinity
  let least = Infinity
  for (const i of under.filter((i) => i >= widest)) {
    rise = Math.max(rise, half[i]! - least)
    least = Math.min(least, half[i]!)
  }
  const line = at(level.crotch) + ((at(level.knee) - at(level.crotch)) * (level.crotch - level.mid)) / (level.crotch - level.knee)
  return { rise, over: at(level.mid) - line - standsOutOf(m) }
}

const taperOk = (t: Taper): boolean => t.rise <= TOLERANCE && t.over <= TOLERANCE

const frontalOk = (c: Check): boolean => shapeOk(c.frontal) && (c.notch ?? c.floor) >= c.floor && c.under <= c.hips + TOLERANCE

const shapeOk = (points: readonly Extremum[]): boolean => {
  const maxima = points.filter((e) => e.kind === 'max')
  const minima = points.filter((e) => e.kind === 'min')
  return maxima.length <= 1 && minima.length <= 1 && (maxima.length === 0 || minima.length === 0 || minima[0]!.y > maxima[0]!.y)
}

const describePoints = (points: readonly Extremum[]): string => points.map((e) => `${e.kind} ${(e.value * 1000).toFixed(1)} mm at y ${e.y.toFixed(3)}`).join(', ') || 'none'

/** The sourced skin half breadths between the chest and the hips (chest, waist, hips: ANSUR II breadths solved with their girths). */
const skinOf = (m: pure.BodyMeasures): { readonly id: string; readonly y: number; readonly half: number }[] =>
  (['chest', 'waist', 'hips'] as const).map((id) => ({ id, y: m.sections.torso[id].height, half: m.sections.torso[id].breadth / 2 }))

const outlines = new Map<string, BodyOutline>()
const outlineOf = (body: (typeof MANNEQUIN_ROW)[number]): BodyOutline => {
  const known = outlines.get(body.id)
  if (known) return known
  const made = bodyOutline(body)
  outlines.set(body.id, made)
  return made
}
const BODIES = MANNEQUIN_ROW.map((body) => [body.id, body] as const)

describe('the outline of the body from the chest to the knee', () => {
  it.each(BODIES)('seen from the front, goes in once (the waist) and out once (the hips) at most, and then only narrows to the knee, for "%s"', (id, body) => {
    const { rows, measures } = outlineOf(body)
    const { frontal, under, hips } = frontalCheck(rows.map((r) => r.y), rows.map((r) => r.half), measures)
    expect(shapeOk(frontal), `${id}: the turning points of the side seen from the front, chest to knee: ${describePoints(frontal)} (hips level y ${measures.sections.torso.hips.height.toFixed(3)})`).toBe(true)
    expect(under, `${id}: the widest under the hips level ${(under * 1000).toFixed(1)} mm against the hips (and the strong thigh's muscle) ${(hips * 1000).toFixed(1)} mm`).toBeLessThanOrEqual(hips + TOLERANCE)
  }, 120_000)

  it.each(BODIES)('seen from the front, narrows no deeper than the narrowest sourced skin breadth between the chest and the hips, for "%s"', (id, body) => {
    const { rows, measures } = outlineOf(body)
    const { notch, floor } = frontalCheck(rows.map((r) => r.y), rows.map((r) => r.half), measures)
    const least = notch ?? floor
    expect(least, `${id}: the outline's narrowing ${(least * 1000).toFixed(1)} mm against the narrowest skin half breadth less the tolerance ${(floor * 1000).toFixed(1)} mm`).toBeGreaterThanOrEqual(floor)
  }, 120_000)

  it.each(BODIES)('seen from the front, passes the sourced skin measures (chest, waist, hips) at their own heights within the tolerance, for "%s"', (id, body) => {
    const { rows, measures } = outlineOf(body)
    for (const s of skinOf(measures)) {
      const row = rows.reduce((a, r) => (Math.abs(r.y - s.y) < Math.abs(a.y - s.y) ? r : a))
      expect(Math.abs(row.half - s.half), `${id}: ${s.id} at y ${s.y.toFixed(3)}: outline ${(row.half * 1000).toFixed(1)} mm against the measure ${(s.half * 1000).toFixed(1)} mm`).toBeLessThanOrEqual(TOLERANCE)
    }
  }, 120_000)

  it.each(BODIES)('seen from the front, passes the sourced breadths of the legs (the mid thigh and the knee station, outer edge to outer edge, with the knees\' spacing) at their own heights within the tolerance, for "%s"', (id, body) => {
    const { rows, measures } = outlineOf(body)
    const leg = (measures.legRestAbduction * Math.PI) / 180
    const level = thighLevels(measures)
    for (const [name, y, station] of [['mid thigh', level.mid, measures.sections.thigh.mid], ['knee station', level.knee, measures.sections.thigh.distal]] as const) {
      // the section's outer edge on the leg's axis (the hip joint spacing, the stance angle), seen from the front: the half breadth of both legs together
      const along = station.at * measures.thigh
      const half = measures.hipJointSpacing / 2 + along * Math.sin(leg) - (station.medial ?? 0) + station.breadth / (2 * Math.cos(leg))
      const row = rows.reduce((a, r) => (Math.abs(r.y - y) < Math.abs(a.y - y) ? r : a))
      expect(Math.abs(row.half - half), `${id}: ${name} at y ${y.toFixed(3)}: outline ${(2 * row.half * 1000).toFixed(1)} mm against the sections ${(2 * half * 1000).toFixed(1)} mm`).toBeLessThanOrEqual(TOLERANCE)
    }
  }, 120_000)

  it.each(BODIES)('seen from the front, the thigh only narrows from the hips to the knee station, and narrows along its length (the mid thigh no broader than the line from the gluteal furrow to the knee), for "%s"', (id, body) => {
    const { rows, measures } = outlineOf(body)
    const { rise, over } = taperCheck(rows.map((r) => r.y), rows.map((r) => r.half), measures)
    expect(rise, `${id}: the outline widens again under the hips by ${(rise * 1000).toFixed(1)} mm`).toBeLessThanOrEqual(TOLERANCE)
    expect(over, `${id}: the mid thigh stands ${(over * 1000).toFixed(1)} mm out of the line from the gluteal furrow to the knee station`).toBeLessThanOrEqual(TOLERANCE)
  }, 120_000)

  it.each(BODIES.filter(([, body]) => body.age >= 18))('seen from the front, one thigh at the knee station is as broad as the ANSUR II lower thigh girth of its BMI gives it, for "%s"', (id, body) => {
    const { rows, measures } = outlineOf(body)
    const y = thighLevels(measures).knee
    const row = rows.reduce((a, r) => (Math.abs(r.y - y) < Math.abs(a.y - y) ? r : a))
    const { distal } = measures.sections.thigh
    // the sourced girth, read here from the survey's own numbers: the class means of lowerthighcircumference (linear between the class centres) at the body's BMI, at its stature, with
    // the strong step's muscle (the thigh's); the section's declared aspect turns it into a breadth (girth over breadth is the same at any size of one ellipse)
    const { adult, bmi, muscle, referenceStatureMm } = ANTHROPOMETRY_REFERENCE.body
    const by = adult.lowerThighCirc![measures.sex].byBmi!
    const centres = bmi.classCentres[measures.sex]
    const x = Math.max(bmi.floor[measures.sex], pure.bmiOfBody(measures.sex, measures.age, measures.build))
    const i = x <= centres[1]! ? 0 : x <= centres[2]! ? 1 : 2
    const classMean = by[i]! + ((by[i + 1]! - by[i]!) * (x - centres[i]!)) / (centres[i + 1]! - centres[i]!)
    const girth = (classMean / 1000) * ((measures.stature * 1000) / referenceStatureMm[measures.sex]) * (measures.muscularity === 'strong' ? (muscle[measures.sex].thighCirc ?? 1) : 1)
    const breadth = ((distal.breadth * girth) / distal.girth) / Math.cos((measures.legRestAbduction * Math.PI) / 180)
    expect(Math.abs(row.half - row.inner - breadth), `${id}: the thigh at the knee station y ${y.toFixed(3)}: ${((row.half - row.inner) * 1000).toFixed(1)} mm against the survey's ${(breadth * 1000).toFixed(1)} mm (girth ${(girth * 1000).toFixed(0)} mm)`).toBeLessThanOrEqual(2 * TOLERANCE)
  }, 120_000)

  it.each(BODIES)('seen from the side, has one lumbar curve and one buttock behind, and at most the belly and the front of the thigh in front, for "%s"', (id, body) => {
    const { rows } = outlineOf(body)
    const ys = rows.map((r) => r.y)
    const back = turningPoints(ys, rows.map((r) => -r.back), TOLERANCE)
    const front = turningPoints(ys, rows.map((r) => r.front), TOLERANCE)
    expect(shapeOk(back), `${id}: behind: ${describePoints(back)}`).toBe(true)
    expect(front.filter((e) => e.kind === 'max').length, `${id}: in front: ${describePoints(front)}`).toBeLessThanOrEqual(2)
  }, 120_000)
})

describe('the outline guard reads real shapes', () => {
  // a smooth real body: one shape-preserving curve (the monotone cubic) through the sourced skin half breadths of each body (chest, waist, hips) and the knee's (the lower thigh girth's
  // section on the leg's axis), sampled as the guard samples the mannequin
  const smooth = (m: pure.BodyMeasures, notch = 0, bulge = 0): { ys: number[]; half: number[] } => {
    const leg = (m.legRestAbduction * Math.PI) / 180
    const distal = m.sections.thigh.distal
    const along = distal.at * m.thigh
    const knee = { y: m.hipHeight - along * Math.cos(leg), half: m.hipJointSpacing / 2 + along * Math.sin(leg) - (distal.medial ?? 0) + distal.breadth / (2 * Math.cos(leg)) }
    // the thigh: as broad as the hips at the gluteal furrow at most, then along the line to the knee station (its mid on that line)
    const level = thighLevels(m)
    const furrow = { y: level.crotch, half: m.sections.torso.hips.breadth / 2 }
    const middle = { y: level.mid, half: furrow.half + ((knee.half - furrow.half) * (level.crotch - level.mid)) / (level.crotch - level.knee) + bulge }
    const points = [knee, middle, furrow, ...skinOf(m).reverse()]
    const curve = pure.monotone(points.map((p) => p.y), points.map((p) => p.half))
    const mid = (m.sections.torso.hips.height + knee.y) / 2
    const ys: number[] = []
    for (let y = m.sections.torso.chest.height; y >= knee.y; y -= OUTLINE_STEP) ys.push(y)
    // the notch: a V 3 cm tall (1.5 cm each way), steeper than the steepest thigh's own fall (a full body's thigh narrows 0.14 mm per mm, the V's sides 0.33): so it goes in and out
    return { ys, half: ys.map((y) => curve(y) - notch * Math.max(0, 1 - Math.abs(y - mid) / 0.015)) }
  }

  it.each(BODIES)('passes one smooth curve through the sourced skin breadths, and fails it with a 5 mm notch half way from the hips to the knee (the thigh going in and out again), for "%s"', (id, body) => {
    const m = pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity })
    const real = smooth(m)
    const good = frontalCheck(real.ys, real.half, m)
    expect(frontalOk(good), `${id}: ${describePoints(good.frontal)}`).toBe(true)
    const notched = smooth(m, 0.005)
    const bad = frontalCheck(notched.ys, notched.half, m)
    expect(taperOk(taperCheck(real.ys, real.half, m)), `${id}: the smooth curve's thigh`).toBe(true)
    // a dent on the steep fall of a full body's thigh does not turn the outline back (no new turning point): the taper check is the one that sees it widen again
    expect(frontalOk(bad) && taperOk(taperCheck(notched.ys, notched.half, m)), `${id}: the notched curve: ${describePoints(bad.frontal)}, widest under the hips ${(bad.under * 1000).toFixed(1)} mm`).toBe(false)
  })

  it.each(BODIES)('fails a thigh whose mid stands 3 mm out of the line from the gluteal furrow to the knee station (beyond the strong muscle), for "%s"', (id, body) => {
    const m = pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity })
    const bulged = smooth(m, 0, 2 * TOLERANCE + standsOutOf(m))
    const t = taperCheck(bulged.ys, bulged.half, m)
    expect(taperOk(t), `${id}: the bulged thigh: rise ${(t.rise * 1000).toFixed(1)} mm, over ${(t.over * 1000).toFixed(1)} mm`).toBe(false)
  })
})
