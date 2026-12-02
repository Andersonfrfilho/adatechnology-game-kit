import { describe, expect, it } from 'vitest'

import { createDestruction, MATERIALS, toLocal } from '../src'
import type { DestructionEvent, Fragment, PartSolid, Vec3 } from '../src'
import { planFragments } from '../src/fracture'

const rng = (seed: number) => (): number => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 2 ** 32
}

/** A cabinet carcass 0.6 x 0.8 x 0.5 m of 18 mm boards (two sides, top, bottom, back) in the part's space: a box that is mostly air. */
const BOARD = 0.018
const CARCASS: PartSolid[] = [
  { center: [-0.3 + BOARD / 2, 0, 0], size: [BOARD, 0.8, 0.5] },
  { center: [0.3 - BOARD / 2, 0, 0], size: [BOARD, 0.8, 0.5] },
  { center: [0, 0.4 - BOARD / 2, 0], size: [0.6 - 2 * BOARD, BOARD, 0.5] },
  { center: [0, -0.4 + BOARD / 2, 0], size: [0.6 - 2 * BOARD, BOARD, 0.5] },
  { center: [0, 0, -0.25 + BOARD / 2], size: [0.6 - 2 * BOARD, 0.8 - 2 * BOARD, BOARD] },
]

/** The solid of `solids` whose box (a millimetre over) holds `point`, or undefined: a point in none of them is in the air of the part. */
const solidHolding = (solids: readonly PartSolid[], point: readonly number[]): PartSolid | undefined =>
  solids.find((s) => [0, 1, 2].every((k) => Math.abs(point[k]! - s.center[k]) <= s.size[k] / 2 + 0.001))

describe('a part made of several solids breaks solid by solid (PartSpec.solids)', () => {
  it('every fragment of a cabinet carcass is cut out of one of its boards, as thin as the board, never out of the air inside it', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const plan = planFragments({ style: 'snap', dims: [0.6, 0.8, 0.5], thickness: BOARD, hit: [0.1, 0.1, 0.25], fragmentSize: [0.08, 0.35], maxFragments: 24, rnd: rng(seed), form: 'granules', solids: CARCASS })
      expect(plan.length).toBeGreaterThanOrEqual(CARCASS.length)
      for (const f of plan) {
        expect(solidHolding(CARCASS, f.center)).toBeDefined()
        expect(Math.min(...f.size)).toBeLessThanOrEqual(BOARD + 1e-9)
      }
      // the same part as one box would have been cut into blocks as thick as the cabinet: that is what the solids stop
      const asBox = planFragments({ style: 'snap', dims: [0.6, 0.8, 0.5], thickness: BOARD, hit: [0.1, 0.1, 0.25], fragmentSize: [0.08, 0.35], maxFragments: 24, rnd: rng(seed), form: 'granules' })
      expect(Math.max(...asBox.map((f) => Math.min(...f.size)))).toBeGreaterThan(0.1)
    }
  })

  it('each board gets a share of the budget by its volume, and a small solid comes off whole', () => {
    const knob: PartSolid = { center: [0, 0, 0.26], size: [0.02, 0.02, 0.02] }
    const plan = planFragments({ style: 'snap', dims: [0.6, 0.8, 0.54], thickness: BOARD, hit: [0, 0, 0.27], fragmentSize: [0.08, 0.35], maxFragments: 24, rnd: rng(7), form: 'granules', solids: [...CARCASS, knob] })
    const fromKnob = plan.filter((f) => solidHolding([knob], f.center))
    expect(fromKnob).toHaveLength(1)
    expect(fromKnob[0]!.size.map((v) => +v.toFixed(6))).toEqual([0.02, 0.02, 0.02])
    expect(plan.length).toBeLessThanOrEqual(24 + CARCASS.length + 1)
  })

  it('in the world, a carcass part with solids drops fragments only where its boards were', () => {
    const w = createDestruction({ seed: 3 })
    const id = w.add({ parts: [{ id: 'carcass', material: 'mdf', shape: { kind: 'box', size: [0.6, 0.8, 0.5] }, position: [0, 0.4, 0], fill: 0.2, solids: CARCASS }] })
    let fragments: Fragment[] = []
    w.on('fracture', (e: DestructionEvent) => {
      if (e.type === 'fracture') fragments = [...e.fragments]
    })
    for (let n = 0; n < 400 && fragments.length === 0; n++) w.hit(id, { type: 'ballistic', point: [0.05, 0.5, 0.26], direction: [0, 0, -1], energy: 1800, caliber: 7.62 })
    expect(fragments.length).toBeGreaterThan(0)
    for (const f of fragments) expect(solidHolding(CARCASS, toLocal([0, 0.4, 0], [0, 0, 0, 1], f.center))).toBeDefined()
  })
})

describe('what a material is made of shapes the pieces it breaks into', () => {
  it('foam tears into lumps of its own size, not into slabs as thick as the cushion', () => {
    const foam = MATERIALS.find((m) => m.id === 'foam')!
    expect(foam.splitForm).toBe('granules')
    const plan = planFragments({ style: 'tear', dims: [0.6, 0.15, 0.6], thickness: 0.15, hit: [0, 0.07, 0], fragmentSize: foam.fragmentSize!, maxFragments: 24, rnd: rng(2), form: foam.splitForm! })
    expect(plan.length).toBeGreaterThanOrEqual(3)
    for (const f of plan) expect(f.shape).toBe('chunk')
    const volume = plan.reduce((sum, f) => sum + f.size[0] * f.size[1] * f.size[2], 0)
    expect(volume).toBeCloseTo(0.6 * 0.15 * 0.6, 9)
  })

  it('a thin plastic wall cracks into irregular plates from where it was hit, never into straight-cut rectangles', () => {
    const plastic = MATERIALS.find((m) => m.id === 'plastic')!
    const hit: Vec3 = [0.05, 0.1, 0.002]
    const plan = planFragments({ style: 'snap', dims: [0.41, 0.4, 0.004], thickness: 0.004, hit, fragmentSize: plastic.fragmentSize!, maxFragments: 24, rnd: rng(5) })
    expect(plan.length).toBeGreaterThanOrEqual(3)
    for (const f of plan) {
      expect(f.shape).toBe('shard')
      expect(f.size[2]).toBeCloseTo(0.004, 9)
      expect(Math.max(f.size[0], f.size[1])).toBeLessThanOrEqual(plastic.fragmentSize![1] * 1.5 + 1e-9)
    }
    expect(Math.min(...plan.map((f) => Math.hypot(f.center[0] - hit[0], f.center[1] - hit[1])))).toBeLessThan(0.15)
  })
})
