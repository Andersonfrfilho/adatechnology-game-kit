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
    // the back's foam pad also stands on the spring tops, against the back frame: the seat cushions are the deep ones
    const cushions = parts.foam.filter((b) => b.rx === 0 && Math.abs(lo(b, 'y') - springTop) < 1e-6 && b.d > 0.3)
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

describe('pouf structure', () => {
  const parts = of('pouf')
  const deckTop = Math.max(...parts.wood.map((b) => hi(b, 'y')))
  it('stands on wood feet and a plywood box that reaches them', () => {
    const feet = parts.wood.filter((b) => lo(b, 'y') === 0)
    expect(feet.length).toBe(4)
    for (const foot of feet) expect(parts.wood.some((b) => lo(b, 'y') === hi(foot, 'y'))).toBe(true)
  })
  it('has one foam block of at least 12 cm on the deck, and no other solid cloth', () => {
    expect(parts.foam.length).toBe(1)
    expect(parts.foam[0]!.h).toBeGreaterThanOrEqual(FOAM_MIN)
    expect(lo(parts.foam[0]!, 'y')).toBeCloseTo(deckTop, 6)
    expect(parts.fabric.filter((b) => !parts.foam.includes(b)).every((b) => thinnest(b) <= 0.0061)).toBe(true)
  })
  it('has a seat on the top', () => {
    expect(build('pouf').spec.seats!.length).toBe(1)
  })
})

describe('box_bed structure', () => {
  const parts = of('box_bed')
  const strips = parts.metal
  const baseTop = Math.max(...strips.map((s) => lo(s, 'y')))
  it('has a wood box base on feet', () => {
    expect(parts.wood.filter((b) => lo(b, 'y') === 0).length).toBeGreaterThanOrEqual(4)
    expect(Math.max(...parts.wood.map((b) => hi(b, 'y')))).toBeCloseTo(baseTop, 6)
  })
  it('lays every spring strip across a head and a foot board', () => {
    expect(strips.length).toBeGreaterThanOrEqual(8)
    for (const strip of strips) {
      const under = (z: number): boolean => parts.wood.some((r) => hi(r, 'y') === strip.y && lo(r, 'z') < z && hi(r, 'z') > z && lo(r, 'x') < strip.x && hi(r, 'x') > strip.x)
      expect(under(lo(strip, 'z') + 0.001), 'board under the head end').toBe(true)
      expect(under(hi(strip, 'z') - 0.001), 'board under the foot end').toBe(true)
      expect(strip.h).toBeLessThan(0.005)
    }
  })
  it('rests a separate foam-core mattress on the springs, with no solid cloth below it', () => {
    const springTop = Math.max(...strips.map((s) => hi(s, 'y')))
    expect(parts.foam.length).toBe(3)
    const core = parts.foam.filter((b) => b.w > 1.2 && b.d > 1.7)
    expect(core.length).toBe(1)
    expect(core[0]!.h).toBeGreaterThanOrEqual(0.2)
    expect(Math.min(...parts.foam.map((b) => lo(b, 'y')))).toBeGreaterThanOrEqual(springTop)
    const cover = parts.fabric.filter((b) => thinnest(b) <= 0.0061 && b.w > 1.2 && b.d > 1.7)
    expect(Math.min(...cover.map((b) => lo(b, 'y')))).toBeCloseTo(springTop, 6)
  })
  it('wraps the base in cloth covers', () => {
    expect(parts.fabric.filter((b) => lo(b, 'y') < baseTop && thinnest(b) <= 0.0061).length).toBeGreaterThanOrEqual(4)
  })
})

describe('upholstered_chair structure', () => {
  const parts = of('upholstered_chair')
  const pads = parts.fabric.filter((b) => thinnest(b) >= 0.04)
  it('has wood legs reaching the floor, rear posts to the full height and a seat board', () => {
    expect(parts.wood.filter((b) => lo(b, 'y') === 0).length).toBe(4)
    expect(parts.wood.filter((b) => lo(b, 'y') === 0 && hi(b, 'y') > 0.9).length).toBe(2)
    const board = parts.wood.find((b) => b.w > 0.4 && b.d > 0.4)!
    expect(board).toBeDefined()
  })
  it('has a 5 cm seat pad on the board and a back pad, both real-thin foam under 6 mm covers', () => {
    expect(pads.length).toBe(2)
    for (const pad of pads) expect(thinnest(pad)).toBeLessThan(FOAM_MIN)
    const board = parts.wood.find((b) => b.w > 0.4 && b.d > 0.4)!
    expect(pads.some((b) => Math.abs(lo(b, 'y') - hi(board, 'y')) < 1e-6)).toBe(true)
  })
  it('has no solid cloth thicker than a pad and nothing under the seat board', () => {
    expect(parts.fabric.filter((b) => thinnest(b) > 0.06)).toEqual([])
    const board = parts.wood.find((b) => b.w > 0.4 && b.d > 0.4)!
    expect(parts.fabric.filter((b) => lo(b, 'y') < lo(board, 'y'))).toEqual([])
  })
})
