import { describe, expect, it } from 'vitest'

import { STREET_SECTION_RULES, drivewayOf, gutterRiseAt, streetSection } from '../src'

const section = streetSection()
const { serviceWidth } = section
const { kerbWidth, flare, sidewalk, gutter } = STREET_SECTION_RULES

describe('the cross-section of a street', () => {
  it('has a 2.00 m sidewalk with a 1.20 m free strip and a service strip beside the kerb, the kerb stone inside it', () => {
    expect(sidewalk).toBe(2)
    expect(serviceWidth).toBeCloseTo(0.8, 9)
    expect(section.bands.map((band) => band.id)).toEqual(['gutter', 'kerb', 'service', 'free'])
    for (let i = 1; i < section.bands.length; i++) expect(section.bands[i]!.d0).toBeCloseTo(section.bands[i - 1]!.d1, 9)
    const free = section.bands.at(-1)!
    expect(free.d1 - free.d0).toBeGreaterThanOrEqual(1.2)
  })

  it('refuses a sidewalk with no service strip deeper than its kerb', () => {
    expect(() => streetSection({ ...STREET_SECTION_RULES, sidewalk: 1.3 })).toThrow(RangeError)
  })

  it('has a gutter beside the kerb, falling toward the kerb at its cross fall, from the road level at its outer edge', () => {
    expect(section.levelAt(-gutter.width)).toBeCloseTo(section.levels.roadway, 9)
    expect(section.levelAt(0 - 1e-9)).toBeCloseTo(section.levels.gutterAtKerb, 6)
    expect((section.levels.roadway - section.levels.gutterAtKerb) / gutter.width).toBeCloseTo(gutter.crossFall, 9)
    expect(section.levels.kerbTop - section.levels.roadway).toBeCloseTo(STREET_SECTION_RULES.kerbHeight, 9)
  })

  it('has the lowest point of the gutter at its inlet, rising with the distance at the least slope', () => {
    const inlets = [20, 80]
    expect(gutterRiseAt(20, inlets)).toBe(0)
    expect(gutterRiseAt(80, inlets)).toBe(0)
    for (let x = 0; x <= 100; x += 2.5) expect(gutterRiseAt(x, inlets)).toBeGreaterThanOrEqual(0)
    expect(gutterRiseAt(50, inlets)).toBeCloseTo(gutter.minSlope * 30, 9)
    expect(gutterRiseAt(10, inlets)).toBeLessThan(gutterRiseAt(0, inlets))
    expect(() => gutterRiseAt(0, [])).toThrow(RangeError)
  })
})

describe('the lowered kerb and access ramp of a vehicle gate (C1)', () => {
  const way = drivewayOf({ x0: 10, x1: 13.4 })

  it('keeps every zone of the ramp inside the service strip: none in the road, none in the free strip', () => {
    expect(way.zones.map((zone) => zone.kind)).toEqual(['flare', 'apron', 'flare'])
    for (const { rect } of way.zones) {
      expect(rect[1]).toBeGreaterThanOrEqual(kerbWidth)
      expect(rect[3]).toBeLessThanOrEqual(serviceWidth + 1e-9)
    }
    expect(way.zones[0]!.rect[0]).toBeCloseTo(10 - flare, 9)
    expect(way.zones[2]!.rect[2]).toBeCloseTo(13.4 + flare, 9)
    expect(way.kerb).toMatchObject({ x0: 10, x1: 13.4, d0: 0, d1: kerbWidth })
  })

  it('has its high edge at the sidewalk behind it (under 1 cm) and its low edge at the road (under 1 cm over it)', () => {
    for (const x of [10, 11.7, 13.4]) {
      expect(Math.abs(way.levelAt(x, serviceWidth) - section.levels.sidewalk)).toBeLessThan(0.01)
      const low = way.levelAt(x, kerbWidth)
      expect(low - section.levels.roadway).toBeLessThan(0.01)
      expect(low - section.levels.roadway).toBeGreaterThanOrEqual(0)
    }
  })

  it('has no step anywhere: the surface moves under 5 mm per centimetre across the gate and its wings, and rejoins the kerb and the sidewalk outside', () => {
    let worst = 0
    for (let x = 8.5; x <= 14.9; x += 0.01) {
      for (let d = 0; d < sidewalk; d += 0.01) {
        worst = Math.max(worst, Math.abs(way.levelAt(x + 0.01, d) - way.levelAt(x, d)), Math.abs(way.levelAt(x, d + 0.01) - way.levelAt(x, d)))
      }
    }
    expect(worst).toBeLessThan(0.005)
    expect(way.levelAt(9.4, 0.1)).toBeCloseTo(0, 9)
    expect(way.levelAt(13.4 + flare + 0.01, 0.1)).toBeCloseTo(0, 9)
    expect(way.levelAt(11.7, sidewalk)).toBe(0)
  })

  it('never lowers the free strip', () => {
    for (let x = 9; x <= 14.4; x += 0.1) for (let d = serviceWidth; d <= sidewalk; d += 0.05) expect(way.levelAt(x, d)).toBeCloseTo(0, 9)
  })

  it('refuses an empty opening', () => {
    expect(() => drivewayOf({ x0: 5, x1: 5 })).toThrow(RangeError)
  })
})
