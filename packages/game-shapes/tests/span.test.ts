import { describe, expect, it } from 'vitest'
import { hangTail, polylineLength, solveSpan, spanStrength } from '../src'
import type { Span, SpanPoint } from '../src'

const ALUMINIUM = { density: 2700, elasticGPa: 69, ultimateMPa: 170 }
const FROM: SpanPoint = [0, 6.3, 0]
const TO: SpanPoint = [0, 3.2, 8]

const makeSpan = (): Span => {
  const pts: SpanPoint[] = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14
    return [0, FROM[1] + (TO[1] - FROM[1]) * t - 0.35 * 4 * t * (1 - t), TO[2] * t]
  })
  return { length: polylineLength(pts), section: 2e-5, material: ALUMINIUM }
}

describe('game-shapes span solver', () => {
  it('balances vertical catenary forces against total cable weight and horizontal forces equally', () => {
    const span = makeSpan()
    const shape = solveSpan({ span, from: FROM, to: TO, segments: 64 })
    const totalWeight = span.material.density * span.section * 9.81 * span.length
    expect(shape.taut).toBe(false)
    expect(shape.forceFrom[0] + shape.forceTo[0]).toBeCloseTo(0, 6)
    expect(shape.forceFrom[2] + shape.forceTo[2]).toBeCloseTo(0, 6)
    expect(-(shape.forceFrom[1] + shape.forceTo[1])).toBeCloseTo(totalWeight, 2)
    expect(Math.hypot(...shape.forceFrom)).toBeCloseTo(shape.pullFrom, 6)
    expect(Math.hypot(...shape.forceTo)).toBeCloseTo(shape.pullTo, 6)
  })

  it('produces opposite axial tension vectors when taut and snaps past ultimateMPa', () => {
    const span = makeSpan()
    const far: SpanPoint = [0, TO[1], Math.sqrt((span.length + 0.05) ** 2 - (TO[1] - FROM[1]) ** 2)]
    const shape = solveSpan({ span, from: FROM, to: far })
    expect(shape.taut).toBe(true)
    expect(shape.snaps).toBe('from')
    expect(shape.tension).toBeGreaterThan(spanStrength(span))
    expect(shape.forceFrom[2]).toBeGreaterThan(0)
    expect(shape.forceTo[2]).toBeLessThan(0)
  })

  it('drops snapped cable cleanly onto ground with hangTail', () => {
    const tail = hangTail({ anchor: TO, length: 8, toward: [0, 0, -1], segments: 41, ground: () => 0, clearance: 0.01 })
    expect(tail[0]).toEqual(TO)
    expect(tail.at(-1)![1]).toBeCloseTo(0.01, 6)
  })
})
