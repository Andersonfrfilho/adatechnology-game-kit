import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructionEvent, PartSpec } from '../src'

/**
 * Every stretch of bare steel is drawn once (CLAUDE.md §13): a stretch of a bar in a block a round knocked out, in a box the crack bared and in the opening round them
 * is one stretch, not a cylinder for each (two cylinders over the same stretch are faces in the same place and flicker). And the lumps of concrete a bar grips run along
 * that bar, from end to end of it, whichever way the member lies.
 */
const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
const RIFLE = { energy: 0.5 * 0.0097 * 850 * 850, caliber: 7.62, penetration: { concrete: 120, steel: 5 } }
const UNITS = { size: [0.1, 0.1, 0.1] as [number, number, number], bond: 'stack' as const, mortar: 'concrete' }

type Expose = Extract<DestructionEvent, { type: 'expose' }>
type Bar = readonly [readonly number[], readonly number[]]

/** Pairs of bars of one `expose` that run along one line over a stretch of it in common (more than a micrometre). */
const overlapping = (bars: readonly Bar[]): number => {
  let n = 0
  const axisOf = ([a, b]: Bar): number => [0, 1, 2].filter((k) => Math.abs(a[k]! - b[k]!) > 1e-9).length === 1 ? [0, 1, 2].find((k) => Math.abs(a[k]! - b[k]!) > 1e-9)! : -1
  bars.forEach((p, i) => {
    const k = axisOf(p)
    if (k < 0) return
    bars.forEach((q, j) => {
      if (j <= i || axisOf(q) !== k) return
      if ([0, 1, 2].some((x) => x !== k && Math.abs(p[0][x]! - q[0][x]!) > 1e-6)) return
      const lo = Math.max(Math.min(p[0][k]!, p[1][k]!), Math.min(q[0][k]!, q[1][k]!))
      const hi = Math.min(Math.max(p[0][k]!, p[1][k]!), Math.max(q[0][k]!, q[1][k]!))
      if (hi - lo > 1e-6) n++
    })
  })
  return n
}

const run = (parts: PartSpec[], joints: Array<{ a: string; b: string; kind: 'rebar' }>, shoot: (round: number) => { from: [number, number, number]; dir: [number, number, number] }, rounds: number, seed = 7) => {
  const world = createDestruction({ seed })
  world.add({ name: 'm', fixed: true, parts, joints }, { id: 'm' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  for (let round = 0; round < rounds; round++) {
    const { from, dir } = shoot(round)
    world.shoot(from, dir, RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
  }
  for (let t = 0; t < 1; t += 1 / 60) world.update(1 / 60)
  return events.filter((e): e is Expose => e.type === 'expose')
}

const pillar = (id: string, y: number, extra: Partial<PartSpec> = {}): PartSpec => ({
  id, material: 'concrete', structure: { role: 'column' }, reinforcement: { ...CAGE }, units: UNITS, shape: { kind: 'box', size: [0.3, 1.2, 0.3] }, position: [0, y, 0], ...extra,
})

describe('bare steel is drawn once, and the lumps on it run along it', () => {
  it('a pillar under rifle fire until it is cut: no two bars drawn over one stretch of steel', () => {
    let bars = 0
    for (const seed of [3, 7, 11]) {
      const exposes = run([pillar('low', 0.6, { anchored: true }), pillar('high', 1.8)], [{ a: 'high', b: 'low', kind: 'rebar' }], (r) => ({ from: [-0.12 + (0.24 * ((r * 7) % 25)) / 24, 0.65, -3], dir: [0, 0, 1] }), 120, seed)
      for (const e of exposes) {
        bars += e.bars.length
        expect(overlapping(e.bars), `seed ${seed}: ${e.part} draws a stretch of steel twice`).toBe(0)
      }
    }
    expect(bars, 'no bar was bared').toBeGreaterThan(0)
  }, 120_000)

  it('a beam (lying along x) under fire: each lump grips its bar from its lowest end along the bar to its highest, along x', () => {
    const beam: PartSpec = { id: 'beam', material: 'concrete', structure: { role: 'beam' }, reinforcement: { ...CAGE }, units: UNITS, shape: { kind: 'box', size: [2.4, 0.3, 0.3] }, position: [0, 1, 0], anchored: true }
    const exposes = run([beam], [], (r) => ({ from: [-0.12 + (0.24 * ((r * 7) % 25)) / 24, 1 + 0.01 * (r % 3), -3], dir: [0, 0, 1] }), 60)
    const lumps = exposes.flatMap((e) => e.lumps ?? [])
    expect(lumps.length, 'no lump on the bars of the beam').toBeGreaterThan(0)
    for (const lump of lumps) {
      const [a, b] = lump.bar!
      // the bar through it runs along the beam (x) and from its low end to its high end, inside the lump
      expect(Math.abs(b[0] - a[0])).toBeGreaterThan(Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2]))
      expect(b[0]).toBeGreaterThan(a[0])
      for (const k of [1, 2]) expect(Math.abs(a[k]! - lump.center[k]!)).toBeLessThanOrEqual(lump.size[k]! / 2 + 1e-6)
    }
  }, 120_000)

  // a wall or a slab is no member: a round crumbles its concrete off the mesh (`wornLocally`), it keeps no lumps on its bars, so its cross bars carry none
  for (const [name, spec, from, dir] of [
    ['wall', { id: 'w', material: 'concrete', structure: { role: 'wall' }, reinforcement: { ...CAGE }, units: UNITS, shape: { kind: 'box', size: [2, 2, 0.15] }, position: [0, 1, 0], anchored: true }, (r: number): [number, number, number] => [0.04 * ((r % 5) - 2), 1 + 0.01 * (r % 3), -1], [0, 0, 1]],
    ['slab', { id: 's', material: 'concrete', structure: { role: 'slab' }, reinforcement: { ...CAGE }, units: UNITS, shape: { kind: 'box', size: [2, 0.12, 2] }, position: [0, 1, 0], anchored: true }, (r: number): [number, number, number] => [0.04 * ((r % 5) - 2), 2, 0.01 * (r % 3)], [0, -1, 0]],
  ] as const) {
    it(`a ${name} under 30 rounds: its bars are bared once each, with no lump on them`, () => {
      const exposes = run([spec as PartSpec], [], (r) => ({ from: from(r), dir: [...dir] }), 30)
      expect(exposes.length, `the ${name} bared no bar`).toBeGreaterThan(0)
      for (const e of exposes) {
        expect(e.lumps ?? []).toEqual([])
        expect(overlapping(e.bars)).toBe(0)
      }
    }, 120_000)
  }
})
