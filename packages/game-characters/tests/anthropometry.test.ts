import { describe, expect, it } from 'vitest'

import { ANTHROPOMETRY_REFERENCE, lengthRuler, rangeRuler } from '../src/index'

const { sources, lengths, inertia, ranges, noRuler } = ANTHROPOMETRY_REFERENCE

describe('anthropometry reference (spec 027 T0.1)', () => {
  it('parses and has entries of every kind', () => {
    expect(lengths.length).toBeGreaterThan(0)
    expect(inertia.length).toBeGreaterThan(0)
    expect(ranges.length).toBeGreaterThan(0)
    expect(noRuler.length).toBeGreaterThan(0)
  })

  it('gives every entry a source that is declared', () => {
    for (const row of [...lengths, ...inertia, ...ranges]) expect(sources[row.source], JSON.stringify(row)).toBeTruthy()
  })

  it('keeps fractions and degrees in a sane span', () => {
    for (const row of lengths) {
      expect(row.fraction).toBeGreaterThan(0.01)
      expect(row.fraction).toBeLessThan(1)
    }
    for (const row of inertia) {
      expect(row.massFraction).toBeGreaterThan(0)
      expect(row.comFraction).toBeLessThan(1)
    }
    for (const row of ranges) {
      expect(row.valueDeg).toBeGreaterThanOrEqual(0)
      expect(row.valueDeg).toBeLessThanOrEqual(180)
    }
  })

  it('de Leva mass fractions add up to the whole body for each sex', () => {
    for (const sex of ['M', 'F'] as const) {
      const of = (segment: string): number => inertia.find((row) => row.segment === segment && row.population === sex && row.source === 'S3')!.massFraction
      const sum = of('head') + of('trunk') + 2 * (of('upperArm') + of('forearm') + of('hand') + of('thigh') + of('shank') + of('foot'))
      expect(sum).toBeCloseTo(1, 2)
    }
  })

  it('reads a ruler for a cited length and range, and none for a number that was never cited', () => {
    expect(lengthRuler('upperArm', 'joint-centre')).toMatchObject({ min: 0.162, max: 0.162, sources: ['S3'] })
    expect(rangeRuler('knee', 'flexion')?.max).toBe(140.3)
    expect(lengthRuler('neck', 'joint-centre')).toBeUndefined()
    expect(rangeRuler('hip', 'rotation')).toBeUndefined()
  })
})
