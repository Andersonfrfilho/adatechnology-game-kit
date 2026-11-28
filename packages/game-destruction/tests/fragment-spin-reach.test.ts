// Copyright (c) 2026 Ada Technology. Licensed under PolyForm Noncommercial 1.0.0.
import { describe, expect, it } from 'vitest'

import { createDestruction, MATERIALS } from '../src'
import type { DestructionEvent, Fragment, Hit } from '../src'

type Vec3 = [number, number, number]

/** Fastest a chip of `SMALL_REACH` spins out today (±15 rad/s per axis, the torn splinters): the bound a fragment that small keeps, bit for bit. */
const SMALL_REACH = 0.1
const CHIP_TIP = Math.sqrt(3) * 15 * SMALL_REACH

const reachOf = (f: Fragment): number => Math.hypot(f.size[0], f.size[1], f.size[2]) / 2
/** The fastest any point of the fragment moves from its spin alone: |ω| · reach. */
const tipOf = (f: Fragment): number => Math.hypot(f.angularVelocity[0], f.angularVelocity[1], f.angularVelocity[2]) * reachOf(f)

const densityOf = (material: string): number => MATERIALS.find((m) => m.id === material)!.density

/**
 * The bound a blow of `energy` joules puts on a part of `mass` kg: no fragment's tip outruns what the whole blow could give the whole part
 * (`sqrt(2E/m)`), unless it is no faster than the fastest small chip.
 */
const tipLimit = (energy: number, mass: number): number => Math.max(CHIP_TIP, Math.sqrt((2 * energy) / mass))

const fragmentsOf = (events: readonly DestructionEvent[]): Fragment[] =>
  events.flatMap((e) => ('fragments' in e && Array.isArray(e.fragments) ? (e.fragments as Fragment[]) : []))

type Case = { readonly material: string; readonly length: number; readonly section: readonly [number, number]; readonly seed: number }

/** One material per fracture style and wood form, so every shape (chunk, shard, splinter, scrap, slab) comes out. */
const MATERIALS_BY_STYLE = ['wood_soft', 'plywood', 'mdf', 'glass', 'concrete', 'brick', 'fabric', 'plastic'] as const
const LENGTHS = [0.05, 0.1, 0.3, 1, 2, 4] as const
const SEEDS = [7, 8, 9] as const

const CASES: Case[] = MATERIALS_BY_STYLE.flatMap((material) =>
  LENGTHS.flatMap((length) => SEEDS.map((seed) => ({ material, length, seed, section: [Math.min(0.3, length), Math.min(0.02, length)] as const }))),
)

type Measured = { readonly fragments: Fragment[]; readonly energy: number; readonly mass: number }

/** Shoot the board until it breaks, then blast what is left: every fragment thrown, with the largest blow that threw it. */
const breakAndMeasure = ({ material, length, section, seed }: Case): Measured => {
  const world = createDestruction({ seed })
  const size: Vec3 = [section[0], length, section[1]]
  const id = world.add({ parts: [{ id: 'b', material, shape: { kind: 'box', size }, position: [0, 0, 0] }] })
  const mass = densityOf(material) * size[0] * size[1] * size[2]
  const fragments: Fragment[] = []
  const shotEnergy = 527
  const shot: Hit = { type: 'ballistic', point: [0, length * 0.3, 0.05], direction: [0, 0, -1], energy: shotEnergy, caliber: 9 }
  let energy = shotEnergy
  let broken = false
  for (let n = 0; n < 200 && !broken; n++) {
    const events = world.hit(id, shot).events
    fragments.push(...fragmentsOf(events))
    broken = events.some((e) => e.type === 'fracture')
  }
  if (!broken) {
    const blast = 2000
    energy = blast
    for (const r of world.explode([0, 0, 0.5], blast, 3, 'test')) fragments.push(...fragmentsOf(r.events))
  }
  return { fragments, energy, mass }
}

describe('a fragment is born spinning by the speed of its tip, not by a fixed rate (CLAUDE.md §12)', () => {
  const measured = CASES.map((c) => ({ c, ...breakAndMeasure(c) }))

  it('the sweep breaks every material and throws every fragment shape', () => {
    const shapes = new Set(measured.flatMap((m) => m.fragments.map((f) => f.shape)))
    expect([...shapes].sort()).toEqual(['chunk', 'scrap', 'shard', 'slab', 'splinter'])
    for (const material of MATERIALS_BY_STYLE) expect(measured.some((m) => m.c.material === material && m.fragments.length > 0), material).toBe(true)
  })

  it('from 5 cm to 4 m, in every style, no tip is born faster than the blow could throw the whole part', () => {
    const worst: string[] = []
    for (const { c, fragments, energy, mass } of measured) {
      const limit = tipLimit(energy, mass)
      const over = fragments.filter((f) => tipOf(f) > limit)
      if (over.length === 0) continue
      const top = over.reduce((a, b) => (tipOf(b) > tipOf(a) ? b : a))
      worst.push(`${c.material} ${c.length} m (seed ${c.seed}): ${over.length}/${fragments.length} over ${limit.toFixed(2)} m/s, worst ${top.shape} reach ${reachOf(top).toFixed(2)} m tip ${tipOf(top).toFixed(2)} m/s`)
    }
    expect(worst).toEqual([])
  })

  it('a fragment no more than 10 cm across keeps the spin it always had: up to ±15 rad/s per axis', () => {
    const small = measured.flatMap((m) => m.fragments).filter((f) => reachOf(f) <= SMALL_REACH)
    expect(small.length).toBeGreaterThan(50)
    // the chips still tumble as fast as before: the cap is on the reach, not on the spin
    expect(Math.max(...small.map((f) => Math.max(...f.angularVelocity.map(Math.abs))))).toBeGreaterThan(4)
  })
})
