import { createArsenal } from '@adatechnology/game-weapons'
import { describe, expect, it } from 'vitest'
import { createDestruction, MATERIALS } from '../src'
import { failureWork, waveWork } from '../src/blast-wave'
import type { BlastCharge, MaterialDef } from '../src'

const c4 = createArsenal().explosives.get('c4')!
const C4: BlastCharge = { tnt: c4.tnt! }
const ORIGIN: [number, number, number] = [0, 1, 0]
const material = (id: string): MaterialDef => MATERIALS.find((def) => def.id === id)!

/** A wall of a wood stove: a cast-iron plate 2 cm thick and 0.45 m square. */
const STOVE_PLATE = { thickness: 0.02, span: 0.45 }

/** Whether the stove plate breaks with the C4 `distance` metres from its face. */
const stovePlateBreaks = (distance: number): boolean => {
  const world = createDestruction({ seed: 1 })
  const { thickness, span } = STOVE_PLATE
  const id = world.add({ parts: [{ id: 'plate', material: 'cast_iron', shape: { kind: 'box', size: [thickness, span, span] }, position: [0, 0, 0], anchored: true }] }, { id: 'stove', position: [distance + thickness / 2, 1, 0] })
  world.explode(ORIGIN, c4.energy, 18, 'test', { charge: C4 })
  return world.part(id, 'plate')!.status === 'broken'
}

/** The wave on the stove plate `distance` metres from the C4. */
const waveOnPlate = (distance: number): ReturnType<typeof waveWork> => {
  const { thickness, span } = STOVE_PLATE
  return waveWork({ tnt: c4.tnt!, distance, reach: 1, area: span * span, mass: material('cast_iron').density * span * span * thickness, thickness })
}

describe('a brittle plate under a blast fails at its elastic deflection (Biggs SDOF, mu = 1)', () => {
  it('the cast-iron stove plate takes half its resistance through its elastic deflection, times the plate load-mass factor', () => {
    const iron = material('cast_iron')
    const { thickness, span } = STOVE_PLATE
    const area = span * span
    const fail = failureWork({ failureMPa: iron.failureMPa!, ductility: iron.ductility, isGlass: false, thickness, span, loaded: area, elasticGPa: iron.failureGPa })
    // Roark 11.4 case 10a: q = sigma t^2 / (0.2874 b^2) = 1.031 MPa, x_el = 0.0444 / 0.2874 sigma b^2 / (E t) = 2.35 mm
    const resistance = (150e6 * (thickness / span) ** 2) / 0.2874
    const elastic = ((0.0444 / 0.2874) * 150e6 * span * span) / (100e9 * thickness)
    expect(fail.pressure).toBeCloseTo(resistance, 3)
    expect(elastic).toBeCloseTo(0.00235, 5)
    // Biggs 1964 table 5.5: K_LM 0.68 of a square simply supported plate, elastic range; 167 J where the thickness and the ductility multiplier asked 5 010 J
    expect(fail.work).toBeCloseTo((0.68 * resistance * area * elastic) / 2, 6)
    expect(fail.work).toBeGreaterThan(160)
    expect(fail.work).toBeLessThan(175)
  })

  it('breaks with the C4 at 0.5 m and holds at 2 m, where the reflected pressure is under its resistance', () => {
    const iron = material('cast_iron')
    const { thickness, span } = STOVE_PLATE
    const fail = failureWork({ failureMPa: iron.failureMPa!, ductility: iron.ductility, isGlass: false, thickness, span, loaded: span * span, elasticGPa: iron.failureGPa })
    const near = waveOnPlate(0.5)
    expect(near.pressure).toBeGreaterThan(fail.pressure)
    expect(near.energy).toBeGreaterThan(fail.work)
    expect(stovePlateBreaks(0.5)).toBe(true)
    // 529 kPa against 1 031 kPa: no work breaks it however long the load lasts
    expect(waveOnPlate(2).pressure).toBeLessThan(fail.pressure)
    expect(stovePlateBreaks(2)).toBe(false)
  })

  it('a thin pane and a brick panel bend through their thickness at mu = 1; a ductile steel sheet keeps its ductility ratio and no load-mass factor', () => {
    const glass = material('glass')
    const brick = material('brick')
    const steel = material('steel')
    const pane = { failureMPa: glass.failureMPa!, ductility: glass.ductility, isGlass: true, thickness: 0.004, span: 1, loaded: 1, elasticGPa: glass.failureGPa }
    const panel = { failureMPa: brick.failureMPa!, ductility: brick.ductility, isGlass: false, thickness: 0.13, span: 3, loaded: 7.5, elasticGPa: brick.failureGPa }
    const sheet = { failureMPa: steel.failureMPa!, ductility: steel.ductility, isGlass: false, thickness: 0.002, span: 0.5, loaded: 0.25 }
    // the 4 mm pane bends 25 mm elastically, past its thickness; the brick has no modulus: both take x_el = t
    for (const plate of [pane, panel]) expect(failureWork(plate).work).toBeCloseTo((0.68 * failureWork(plate).pressure * plate.loaded * plate.thickness) / 2, 9)
    expect(brick.failureGPa).toBeUndefined()
    const yielding = (0.5 + 0.5 * sheet.ductility) * failureWork(sheet).pressure * sheet.loaded * sheet.thickness * (1 + 25 * sheet.ductility * sheet.ductility)
    expect(failureWork(sheet).work).toBeCloseTo(yielding, 9)
    expect(failureWork({ ...sheet, elasticGPa: steel.elastic!.alongGPa })).toEqual(failureWork(sheet))
    // the pane still fails at 6.3 kPa, inside the window breakage of blast trials (under 3.4 kPa to 14 kPa)
    expect(failureWork(pane).pressure).toBeGreaterThan(3400)
    expect(failureWork(pane).pressure).toBeLessThan(14000)
  })
})
