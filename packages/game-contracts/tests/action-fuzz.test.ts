import { describe, expect, it } from 'vitest'

import type { CatalogueSource } from '../src'
import { actionFuzz, extremesOf, mulberry32 } from '../../../test-support/action-fuzz'

interface Sample {
  readonly name: string
  readonly energy: number
  readonly mass?: number
}

// a made-up catalogue built from numbers (the guards of each package draw from the SDK's own list): the energies are not in order
const catalogueOf = (count: number): CatalogueSource<Sample> => ({
  catalogue: 'samples',
  items: Array.from({ length: count }, (_, index) => ({ name: `sample-${index}`, energy: ((index * 7) % count) + 1, ...(index % 3 === 0 ? {} : { mass: index }) })),
  idOf: (item) => item.name,
})
const ACTIONS = Array.from({ length: 4 }, (_, index) => `action-${index}`)

describe('mulberry32', () => {
  it('gives the same sequence from the same seed and stays in [0, 1)', () => {
    const first = mulberry32(42)
    const second = mulberry32(42)
    const drawn = Array.from({ length: 1000 }, () => first())
    expect(Array.from({ length: 1000 }, () => second())).toEqual(drawn)
    expect(drawn.every((value) => value >= 0 && value < 1)).toBe(true)
    expect(Array.from({ length: 1000 }, mulberry32(43))).not.toEqual(drawn)
  })
})

describe('actionFuzz', () => {
  const source = catalogueOf(13)

  it('draws the same cases from the same seed, byte for byte', () => {
    const options = { source, actions: ACTIONS, seed: 20261211, samples: 64 }
    expect(JSON.stringify(actionFuzz(options))).toBe(JSON.stringify(actionFuzz(options)))
    expect(actionFuzz({ ...options, seed: 20261212 })).not.toEqual(actionFuzz(options))
  })

  it('draws only items of the source and the actions given, every number in its range', () => {
    const cases = actionFuzz({ source, actions: ACTIONS, seed: 7, samples: 256 })
    const ids = new Set(source.items.map(source.idOf))
    expect(cases).toHaveLength(256)
    for (const drawn of cases) {
      expect(drawn.catalogue).toBe('samples')
      expect(ids.has(drawn.id)).toBe(true)
      expect(ACTIONS).toContain(drawn.action)
      expect(drawn.point.every((axis) => axis >= 0 && axis < 1)).toBe(true)
      expect(drawn.angle >= 0 && drawn.angle < 90).toBe(true)
      expect(drawn.intensity >= 0 && drawn.intensity < 1).toBe(true)
    }
    // 256 draws over 13 items and 4 actions reach every one of them
    expect(new Set(cases.map((drawn) => drawn.id)).size).toBe(ids.size)
    expect(new Set(cases.map((drawn) => drawn.action)).size).toBe(ACTIONS.length)
  })

  it('draws nothing from an empty catalogue or with no action', () => {
    expect(actionFuzz({ source: catalogueOf(0), actions: ACTIONS, seed: 1, samples: 8 })).toEqual([])
    expect(actionFuzz({ source, actions: [], seed: 1, samples: 8 })).toEqual([])
  })
})

describe('extremesOf', () => {
  it('finds the smallest and the largest value in the source', () => {
    const source = catalogueOf(13)
    const energies = source.items.map((item) => item.energy)
    const extremes = extremesOf(source, 'energy')
    expect(extremes?.min.energy).toBe(Math.min(...energies))
    expect(extremes?.max.energy).toBe(Math.max(...energies))
  })

  it('follows a newly added maximum without touching the call', () => {
    const source = catalogueOf(13)
    const before = extremesOf(source, 'energy')
    const stronger: Sample = { name: 'stronger', energy: (before?.max.energy ?? 0) + 1 }
    const grown: CatalogueSource<Sample> = { ...source, items: [...source.items, stronger] }
    expect(extremesOf(grown, 'energy')?.max).toBe(stronger)
    expect(extremesOf(grown, 'energy')?.min).toBe(before?.min)
  })

  it('leaves out items without the value, and gives null when none has it', () => {
    const source = catalogueOf(13)
    const withMass = source.items.filter((item) => item.mass !== undefined).map((item) => item.mass as number)
    expect(extremesOf(source, 'mass')?.max.mass).toBe(Math.max(...withMass))
    expect(extremesOf(source, 'mass')?.min.mass).toBe(Math.min(...withMass))
    expect(extremesOf(catalogueOf(0), 'energy')).toBeNull()
  })
})
