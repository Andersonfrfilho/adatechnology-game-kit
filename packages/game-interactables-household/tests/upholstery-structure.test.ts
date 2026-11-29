import { describe, expect, it } from 'vitest'
import { boxes, build } from './helpers'

type Box = ReturnType<typeof boxes>[number]

const FOAM_MIN = 0.12
const lo = (b: Box, axis: 'x' | 'y' | 'z'): number => (axis === 'y' ? b.y : b[axis] - (axis === 'x' ? b.w : b.d) / 2)
const hi = (b: Box, axis: 'x' | 'y' | 'z'): number => (axis === 'y' ? b.y + b.h : b[axis] + (axis === 'x' ? b.w : b.d) / 2)
const thinnest = (b: Box): number => Math.min(b.w, b.h, b.d)
const volume = (b: Box): number => b.w * b.h * b.d

function of(type: string): { wood: Box[]; metal: Box[]; fabric: Box[]; foam: Box[] } {
  const all = boxes(build(type).rec.primitives)
  const fabric = all.filter((b) => b.material === 'fabric')
  return {
    wood: all.filter((b) => b.material === 'wood'),
    metal: all.filter((b) => b.material === 'metal'),
    fabric,
    foam: fabric.filter((b) => thinnest(b) >= FOAM_MIN),
  }
}

describe.each(['sofa', 'armchair'])('%s structure', (type) => {
  const parts = of(type)
  it('has a wood frame that reaches the floor', () => {
    expect(parts.wood.filter((b) => lo(b, 'y') === 0).length).toBeGreaterThanOrEqual(4)
    expect(parts.wood.reduce((sum, b) => sum + volume(b), 0)).toBeGreaterThan(type === 'sofa' ? 0.01 : 0.004)
  })
  it('carries the seat on 4 to 6 spring strips between a front and a back wood rail', () => {
    const strips = parts.metal
    expect(strips.length).toBeGreaterThanOrEqual(4)
    expect(strips.length).toBeLessThanOrEqual(6)
    for (const strip of strips) {
      const back = parts.wood.find((r) => hi(r, 'y') === strip.y && lo(r, 'z') < lo(strip, 'z') && hi(r, 'z') > lo(strip, 'z') && lo(r, 'x') < strip.x && hi(r, 'x') > strip.x)
      const front = parts.wood.find((r) => hi(r, 'y') === strip.y && lo(r, 'z') < hi(strip, 'z') && hi(r, 'z') > hi(strip, 'z') && lo(r, 'x') < strip.x && hi(r, 'x') > strip.x)
      expect(back, 'rail under the back end').toBeDefined()
      expect(front, 'rail under the front end').toBeDefined()
      expect(strip.h).toBeLessThan(0.005)
      expect(strip.w).toBeLessThan(0.011)
    }
  })
  it('rests separate foam seat cushions on the springs', () => {
    const springTop = Math.max(...parts.metal.map((s) => hi(s, 'y')))
    const cushions = parts.foam.filter((b) => b.rx === 0 && Math.abs(lo(b, 'y') - springTop) < 1e-6)
    expect(cushions.length).toBe(type === 'sofa' ? 3 : 1)
    for (const cushion of cushions) expect(cushion.h).toBeGreaterThanOrEqual(FOAM_MIN)
  })
  it('has no solid fabric block under the frame top', () => {
    const frameTop = Math.min(...parts.metal.map((s) => lo(s, 'y')))
    expect(parts.foam.filter((b) => lo(b, 'y') < frameTop - 1e-6)).toEqual([])
  })
})

describe.each(['bed_double', 'bed_single'])('%s structure', (type) => {
  const parts = of(type)
  it('keeps the wood frame on legs, with slats under the mattress', () => {
    expect(parts.wood.filter((b) => lo(b, 'y') === 0).length).toBeGreaterThanOrEqual(4)
    const slats = parts.wood.filter((b) => b.w > 0.7 && b.h <= 0.03 && b.d < 0.1)
    expect(slats.length).toBeGreaterThanOrEqual(8)
  })
  it('has a foam core inside thin cloth covers, resting on the slats', () => {
    const slatTop = Math.max(...parts.wood.filter((b) => b.h <= 0.03 && b.d < 0.1).map((b) => hi(b, 'y')))
    const core = parts.foam.filter((b) => b.w > 0.7 && b.d > 1.5)
    expect(core.length).toBe(1)
    expect(core[0]!.h).toBeGreaterThanOrEqual(FOAM_MIN)
    const cover = parts.fabric.filter((b) => thinnest(b) <= 0.0061 && b.w > 0.7 && b.d > 1.5)
    expect(cover.length).toBeGreaterThanOrEqual(2)
    expect(Math.min(...cover.map((b) => lo(b, 'y')))).toBeCloseTo(slatTop, 6)
  })
  it('has no solid fabric block below the mattress', () => {
    expect(parts.foam.filter((b) => lo(b, 'y') < 0.3 - 1e-6)).toEqual([])
  })
})
