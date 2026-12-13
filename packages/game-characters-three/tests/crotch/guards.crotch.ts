import { describe, expect, it } from 'vitest'

import { MANNEQUIN_ROW } from '../../src/testing'
import { azimuthAt, azimuthLevels, crotchBody, dihedralSplit, junctionTurning, spacing } from '../helpers/crotch-measure'

/**
 * The three guards of the lower trunk's junction (spec 027 phase 0, plano-virilha.md section 6). Each compares the junction with the rest of the SAME skin: no number is calibrated from a print.
 * They are red on the lower trunk of 2026-12-12 (loft of rings, HEAD 695b42f1c) and stay outside the package's suite (vitest.crotch.config.ts) until phase 3 wires them in.
 */
const BODIES = MANNEQUIN_ROW.map((body) => [body.id, body] as const)

describe('g1: the junction has no crease', () => {
  it.each(BODIES)('turns the front\'s normal in no column between the waist and 5 cm under the crotch faster than anywhere else in the same skin, for "%s"', (_id, body) => {
    const b = crotchBody(body)
    const { band, rest } = junctionTurning(b)
    b.dispose()
    expect(band.value, `the most in the junction (${band.value.toFixed(2)} deg/cm at x ${band.x.toFixed(3)}, y ${band.y.toFixed(3)}) against the most in the rest of the skin (${rest.value.toFixed(2)} at x ${rest.x.toFixed(3)}, y ${rest.y.toFixed(3)})`).toBeLessThanOrEqual(rest.value)
  })
})

describe('g2: the front has no panel', () => {
  it.each(BODIES)('has no ring between the waist and the crotch flatter in front (azimuth at half the half breadth) than the flatter of the waist and the thigh at the crotch, for "%s"', (_id, body) => {
    const b = crotchBody(body)
    const levels = azimuthLevels(b)
    const waist = azimuthAt(b, levels[levels.length - 1]!, 0.5)
    const crotch = azimuthAt(b, levels[0]!, 0.5)
    const floor = Math.min(waist, crotch)
    let flattest = Infinity
    let where = NaN
    for (const y of levels) {
      const a = azimuthAt(b, y, 0.5)
      if (a < flattest) [flattest, where] = [a, y]
    }
    b.dispose()
    expect(flattest, `the flattest ring (${flattest.toFixed(1)} deg at y ${where.toFixed(3)}) against the waist (${waist.toFixed(1)}) and the thigh at the crotch (${crotch.toFixed(1)})`).toBeGreaterThanOrEqual(floor)
  })
})

describe('g3: the saddle has no notch', () => {
  it.each(BODIES)('has no sharper fold in the saddle region than in the rest of the skin, for "%s"', (_id, body) => {
    const b = crotchBody(body)
    const { saddle, rest } = dihedralSplit(b)
    b.dispose()
    expect(saddle.angle, `the largest dihedral in the saddle region (${saddle.angle.toFixed(1)} deg) against the rest of the skin (${rest.angle.toFixed(1)})`).toBeLessThanOrEqual(rest.angle)
  })

  it.each(BODIES)('spaces neighbouring rings along every column within 2:1, for "%s"', (_id, body) => {
    const b = crotchBody(body)
    const { ratio, column, spans } = spacing(b)
    b.dispose()
    expect(ratio, `the widest ratio between neighbouring spans (column ${column}, spans in cm ${spans.map((s) => s.toFixed(2)).join(' ')})`).toBeLessThanOrEqual(2)
  })
})
