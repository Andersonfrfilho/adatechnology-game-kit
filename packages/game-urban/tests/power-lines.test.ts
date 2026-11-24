import { describe, expect, it } from 'vitest'

import { createUrban, dropPointOf } from '../src'
import type { PoleAttachments, WirePoint } from '../src'

const kit = createUrban()
const POLE = 'concrete_distribution'
/** Four poles 32 m apart on the +z sidewalk of a street along x, the arm turned over the road, a transformer on the third. */
const STATIONS = [0, 32, 63, 95].map((x, index) => ({ x, z: 5.5, ry: Math.PI / 2, transformer: index === 2 }))
const run: PoleAttachments[] = STATIONS.map((station) => kit.power.attachments(POLE, station))

const pairsOf = (points: readonly WirePoint[]): Array<[WirePoint, WirePoint]> => {
  const pairs: Array<[WirePoint, WirePoint]> = []
  for (let index = 0; index < points.length; index += 2) pairs.push([points[index] as WirePoint, points[index + 1] as WirePoint])
  return pairs
}
const same = (a: WirePoint, b: WirePoint): boolean => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-9

describe('the distribution pole', () => {
  it('carries the medium voltage on its crossarm over the secondary rack, the telecom lowest, all over 5 m', () => {
    const [pole] = run
    const mv = Math.min(...pole!.mediumVoltage.map((point) => point[1]))
    const lv = pole!.lowVoltage.map((point) => point[1])
    expect(pole!.mediumVoltage).toHaveLength(3)
    expect(pole!.lowVoltage).toHaveLength(4)
    expect(mv).toBeGreaterThan(9.5)
    expect(mv).toBeLessThan(10.5)
    expect(Math.max(...lv)).toBeLessThan(mv - 1.5)
    expect(Math.min(...lv)).toBeGreaterThan(7)
    expect(pole!.telecom[1]).toBeLessThan(Math.min(...lv))
    expect(pole!.telecom[1]).toBeGreaterThan(5)
  })

  it('lays every conductor along the street: on a street along x the phases and the spools of one pole differ only across it (z) and up', () => {
    for (const pole of run) for (const point of [...pole.mediumVoltage, ...pole.lowVoltage]) expect(point[0]).toBeCloseTo(pole.mediumVoltage[0]![0])
  })

  it('throws for a pole that carries no line', () => {
    expect(() => kit.power.attachments('concrete_arm', { x: 0, z: 0 })).toThrow(/no power line/)
  })

  it('a drop leaves from the face turned toward the house', () => {
    const [pole] = run
    expect(dropPointOf(pole!, [10, -20])).toBe(pole!.drop.road)
    expect(dropPointOf(pole!, [10, 20])).toBe(pole!.drop.field)
  })
})

describe('the spans of a power line', () => {
  const b = kit.builder({ seed: 7 })
  const wires = kit.power.draw(b, [run])

  it('costs three parts, one per kind of conductor', () => {
    expect(b.scene().parts.filter((part) => part.shape === 'wires')).toHaveLength(3)
  })

  it('runs every conductor from its place on one pole to the same place on the next, never anywhere else', () => {
    for (const [kind, ends] of [
      ['mediumVoltage', (pole: PoleAttachments) => pole.mediumVoltage],
      ['lowVoltage', (pole: PoleAttachments) => pole.lowVoltage],
      ['telecom', (pole: PoleAttachments) => [pole.telecom]],
    ] as const) {
      const pieces = pairsOf(wires[kind])
      for (let index = 0; index + 1 < run.length; index++) {
        for (const [conductor, from] of ends(run[index]!).entries()) {
          const to = ends(run[index + 1]!)[conductor]!
          expect(pieces.some(([a]) => same(a, from)), `${kind} ${conductor} leaves pole ${index}`).toBe(true)
          expect(pieces.some(([, z]) => same(z, to)), `${kind} ${conductor} reaches pole ${index + 1}`).toBe(true)
        }
      }
    }
  })

  it('every span hangs a few tens of centimetres, and no point of any wire is near the ground', () => {
    const all = [...wires.mediumVoltage, ...wires.lowVoltage, ...wires.telecom]
    expect(Math.min(...all.map((point) => point[1]))).toBeGreaterThan(5)
    const [first, second] = run
    const chord = (first!.lowVoltage[3]![1] + second!.lowVoltage[3]![1]) / 2
    const lowest = Math.min(...pairsOf(wires.lowVoltage).filter(([a, z]) => a[0] >= first!.lowVoltage[3]![0] && z[0] <= second!.lowVoltage[3]![0] && Math.abs(a[2] - first!.lowVoltage[3]![2]) < 1e-9).flatMap(([a, z]) => [a[1], z[1]]))
    expect(chord - lowest).toBeGreaterThan(0.2)
    expect(chord - lowest).toBeLessThan(0.8)
  })

  it('never runs diagonally: every piece of a span stays on the line between its poles', () => {
    const bare = kit.power.draw(kit.builder({ seed: 7 }), [STATIONS.map((station) => kit.power.attachments(POLE, { ...station, transformer: false }))])
    for (const [a, z] of pairsOf([...bare.mediumVoltage, ...bare.lowVoltage, ...bare.telecom])) expect(Math.abs(z[2] - a[2])).toBeLessThan(1e-9)
  })

  it('is the same for the same poles', () => {
    expect(kit.power.draw(kit.builder({ seed: 1 }), [run])).toEqual(wires)
  })
})
