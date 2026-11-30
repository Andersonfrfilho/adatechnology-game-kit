import { describe, expect, it } from 'vitest'

import { hangTail, polylineLength, solveSpan, spanStrength } from '../src'
import type { Span, Vec3 } from '../src'

// the padrão's drop: 2 x 10 mm² aluminium conductors (E 69 GPa, 170 MPa), strung from the pole's head to the house with 35 cm of sag
const ALUMINIUM = { density: 2700, elasticGPa: 69, ultimateMPa: 170 }
const POLE_HEAD: Vec3 = [0, 6.3, 0]
const HOUSE: Vec3 = [0, 3.2, 8]
const strung = (): Vec3[] => Array.from({ length: 15 }, (_, i): Vec3 => {
  const t = i / 14
  return [0, POLE_HEAD[1] + (HOUSE[1] - POLE_HEAD[1]) * t - 0.35 * 4 * t * (1 - t), HOUSE[2] * t]
})
const drop = (): Span => ({ length: polylineLength(strung()), section: 2e-5, material: ALUMINIUM })

describe('a wire strung between two points hangs as a catenary of its length and snaps past its material', () => {
  it('between the pole and the house it hangs with its strung length, its ends where they are, below the straight line, on a pull far under its strength', () => {
    const span = drop()
    const shape = solveSpan({ span, from: POLE_HEAD, to: HOUSE, segments: 64 })
    expect(shape.points[0]).toEqual(POLE_HEAD)
    expect(shape.points.at(-1)![1]).toBeCloseTo(HOUSE[1], 6)
    expect(shape.points.at(-1)![2]).toBeCloseTo(HOUSE[2], 6)
    expect(polylineLength(shape.points)).toBeCloseTo(span.length, 2)
    const middle = shape.points[32]!
    expect(middle[1]).toBeLessThan((POLE_HEAD[1] + HOUSE[1]) / 2)
    expect(shape.taut).toBe(false)
    expect(shape.snaps).toBeNull()
    // the pull of a light wire hanging is its weight's order: a few newtons, against 3.4 kN to break
    expect(shape.tension).toBeLessThan(50)
    expect(spanStrength(span)).toBeCloseTo(3400, 0)
  })

  it('the pole fallen toward the house: the ends come nearer, the wire hangs deeper and lies on the ground where it would go under it', () => {
    const span = drop()
    const fallen: Vec3 = [0, 0.3, 5.5]
    const shape = solveSpan({ span, from: fallen, to: HOUSE, segments: 64, ground: () => 0, clearance: 0.008 })
    expect(shape.snaps).toBeNull()
    for (const p of shape.points) expect(p[1]).toBeGreaterThanOrEqual(0.008 - 1e-9)
    expect(Math.min(...shape.points.map((p) => p[1]))).toBeCloseTo(0.008, 6)
  })

  it('pulled straight past its length it stretches as aluminium does: a millimetre holds, a few centimetres snap it at the end that pulls the harder', () => {
    const span = drop()
    const far = (stretch: number): Vec3 => {
      const reach = span.length + stretch
      const rise = HOUSE[1] - POLE_HEAD[1]
      return [0, HOUSE[1], POLE_HEAD[2] + Math.sqrt(reach * reach - rise * rise)]
    }
    const holds = solveSpan({ span, from: POLE_HEAD, to: far(0.001) })
    expect(holds.taut).toBe(true)
    expect(holds.snaps).toBeNull()
    // E A ε: 69 GPa x 20 mm² x 1 mm over the span
    expect(holds.tension).toBeCloseTo((69e9 * 2e-5 * 0.001) / span.length, -2)
    const snaps = solveSpan({ span, from: POLE_HEAD, to: far(0.05) })
    expect(snaps.snaps, 'the pole end is the higher one: it carries more of the weight').toBe('from')
    expect(snaps.tension).toBeGreaterThan(spanStrength(span))
  })

  it('a copper wire of the same section holds more before it snaps than an aluminium one, by its strength', () => {
    const copper: Span = { ...drop(), material: { density: 8960, elasticGPa: 117, ultimateMPa: 250 } }
    expect(spanStrength(copper)).toBeGreaterThan(spanStrength(drop()))
  })

  it('snapped, what is left hangs from the end that held straight down to the ground and lies along it toward where it went, its whole length', () => {
    const tail = hangTail({ anchor: HOUSE, length: 8, toward: [0, 0, -1], segments: 81, ground: () => 0, clearance: 0.008 })
    expect(tail[0]).toEqual(HOUSE)
    expect(polylineLength(tail)).toBeCloseTo(8, 1)
    const onGround = tail.filter((p) => p[1] < 0.01)
    expect(onGround.length).toBeGreaterThan(0)
    expect(tail.at(-1)![2]).toBeLessThan(HOUSE[2])
    expect(tail.at(-1)![1]).toBeCloseTo(0.008, 6)
  })
})
