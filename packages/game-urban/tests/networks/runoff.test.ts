import { describe, expect, it } from 'vitest'

import { BED_SOAK, createRunoff } from '../../src/networks'
import type { RunoffParams } from '../../src/networks'

const STREET: RunoffParams = {
  x0: 0,
  x1: 60,
  halfRoad: 5,
  sidewalk: 1.8,
  inlets: [{ id: 'near_a', x: 10.5, side: 0 }, { id: 'near_b', x: 40.5, side: 0 }, { id: 'far_a', x: 25.5, side: 1 }],
  downspouts: [{ id: 'house_1', x: 15.5, side: 0, area: 80 }, { id: 'house_2', x: 50.5, side: 0, area: 60 }],
  beds: [{ id: 'bed_1', x0: 20, x1: 23, side: 0, depth: 0.8 }],
}

const run = (state: ReturnType<typeof createRunoff>, seconds: number, rain: number): void => {
  for (let t = 0; t < seconds; t += 0.25) state.step(0.25, rain)
}

describe('the rain on a street', () => {
  it('runs nowhere while it does not rain', () => {
    const state = createRunoff(STREET)
    run(state, 120, 0)
    expect(state.balance()).toEqual({ fallen: 0, taken: 0, stored: 0, evaporated: 0 })
  })

  it('takes every litre that falls into a store or an inlet, and no litre more', () => {
    const state = createRunoff(STREET)
    run(state, 300, 40)
    const { fallen, taken, stored, evaporated } = state.balance()
    expect(fallen).toBeGreaterThan(0)
    expect(taken).toBeGreaterThan(0)
    expect(taken + stored + evaporated).toBeCloseTo(fallen, 0)
  })

  it('leads the water of every downspout along the gutter to an inlet', () => {
    const state = createRunoff(STREET)
    for (const spout of STREET.downspouts) {
      const path = state.pathOfDownspout(spout.id)
      expect(path.cells.length, spout.id).toBeGreaterThan(0)
      expect(path.inlet, spout.id).toBeGreaterThanOrEqual(0)
    }
  })

  it('leads the water of every sidewalk cell, canteiros included, across to the gutter and on to an inlet', () => {
    const state = createRunoff(STREET)
    for (const side of [0, 1] as const) for (let cell = 0; cell < state.count; cell++) expect(state.pathOfSidewalk(side, cell).inlet, `side ${side} cell ${cell}`).toBeGreaterThanOrEqual(0)
    expect(state.cellsOfBed(0).length).toBeGreaterThan(0)
  })

  it('soaks a planting bed first and only then lets it run over onto the sidewalk', () => {
    const state = createRunoff({ ...STREET, downspouts: [], inlets: [{ id: 'only', x: 5.5, side: 0 }] })
    const bedCell = state.cellsOfBed(0)[0]!
    run(state, 5, 20)
    expect(state.soil[0]!).toBeGreaterThan(0)
    expect(state.sheet[bedCell]!).toBeCloseTo(0, 6)
    run(state, 3600, 20)
    expect(state.soil[0]!).toBeCloseTo(state.soilCapacity[0]!, 3)
    expect(state.soilCapacity[0]!).toBeCloseTo(3 * 0.8 * BED_SOAK, 3)
  })

  it('ponds at an inlet that is blocked or whose gallery is broken, and takes nothing there', () => {
    const state = createRunoff(STREET)
    state.blocked[0] = 1
    run(state, 400, 60)
    expect(state.pond[0]!).toBeGreaterThan(0)
    const broken = createRunoff(STREET)
    broken.isGalleryBroken = true
    run(broken, 200, 60)
    expect(broken.balance().taken).toBe(0)
    expect(broken.pond.some((litres) => litres > 0)).toBe(true)
  })

  it('lets go of everything on reset', () => {
    const state = createRunoff(STREET)
    run(state, 100, 30)
    state.reset()
    expect(state.balance()).toEqual({ fallen: 0, taken: 0, stored: 0, evaporated: 0 })
  })

  it('dries after the rain stops: the sheet first, the puddles after, the soil of the beds last, and every litre is accounted for', () => {
    const state = createRunoff({ ...STREET, inlets: [{ id: 'only', x: 5.5, side: 0 }] })
    state.isGalleryBroken = true
    run(state, 1800, 30)
    const wet = { sheet: state.sheet.reduce((a, b) => a + b, 0), pond: state.pond.reduce((a, b) => a + b, 0), soil: state.soil[0]! }
    expect(wet.pond).toBeGreaterThan(0)
    run(state, 120, 0)
    const after = { sheet: state.sheet.reduce((a, b) => a + b, 0), pond: state.pond.reduce((a, b) => a + b, 0), soil: state.soil[0]! }
    expect(after.sheet / wet.sheet).toBeLessThan(after.pond / wet.pond)
    expect(after.pond / wet.pond).toBeLessThan(after.soil / wet.soil)
    run(state, 6000, 0)
    const { fallen, taken, stored, evaporated } = state.balance()
    expect(taken + stored + evaporated).toBeCloseTo(fallen, 0)
    expect(state.soil[0]!).toBeLessThan(wet.soil * 0.01)
  })
})
