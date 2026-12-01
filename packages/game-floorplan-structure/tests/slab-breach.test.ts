import { createDestruction } from '@adatechnology/game-destruction'
import { EXPLOSIVES } from '@adatechnology/game-weapons'
import { describe, expect, it } from 'vitest'

import { SLAB_PANEL_DEFAULTS, slabPanelsOf, toDestructibleSpec } from '../src'
import { engine } from './support'
import type { StructuredResult } from '../src'

/** A charge of the arsenal: its blast energy and its TNT equivalent. */
function charge(id: string): { energy: number; tnt: number } {
  const explosive = EXPLOSIVES.find((x) => x.id === id)
  if (!explosive?.tnt) throw new Error(`no charge ${id} with its TNT equivalent in the arsenal`)
  return { energy: explosive.energy, tnt: explosive.tnt }
}
const C4 = charge('c4'), M67 = charge('m67')

const townhouse = () => toDestructibleSpec((engine.generate('townhouse', { seed: 3, state: 'normal' }) as StructuredResult).structure)

/** Blasts `tnt` kg of TNT `below` metres under the middle of a floor slab panel and returns that panel's state after the dust settles. */
function blastUnder({ tnt, energy }: { tnt: number; energy: number }, below: number) {
  const spec = townhouse()
  const panel = spec.parts.find((p) => /^slab_1_p\d+$/.test(p.id))!
  const world = createDestruction({ seed: 3 })
  const id = world.add(spec)
  const half = panel.shape.kind === 'box' ? panel.shape.size[1] / 2 : 0
  const [x, y, z] = panel.position
  world.explode([x, y - half - below, z], energy, 15, undefined, { charge: { tnt } })
  for (let t = 0; t < 4; t += 0.1) world.update(0.1)
  return { panel, state: world.state(id)!.parts.find((p) => p.id === panel.id) }
}

describe('a floor slab under a blast', () => {
  it('is concrete in blocks over its steel, as the beams and pillars are: a blast takes out only the blocks it reaches', () => {
    const panel = townhouse().parts.find((p) => /^slab_1_p\d+$/.test(p.id))!
    expect(panel.units).toBeDefined()
    expect(panel.reinforcement).toBeDefined()
  })

  it('a C4 charge (0.76 kg of TNT) 10 cm under it opens a hole through it', () => {
    const { state } = blastUnder(C4, 0.1)
    expect(state?.stage).toBe(2)
    expect(state?.opening?.radius).toBeGreaterThan(0.3)
  })

  it('an M67 (0.24 kg of TNT) 15 cm under it opens a smaller hole than the C4 does', () => {
    const grenade = blastUnder(M67, 0.15).state?.opening?.radius ?? 0
    const c4 = blastUnder(C4, 0.1).state?.opening?.radius ?? 0
    expect(grenade).toBeGreaterThan(0)
    expect(grenade).toBeLessThan(c4)
  })
})

describe('slab panels', () => {
  it('each panel covers its own share of the slab: its footprint is inside its rectangle and no two panels share any of it', () => {
    const structure = (engine.generate('townhouse', { seed: 3, state: 'normal' }) as StructuredResult).structure
    const panels = slabPanelsOf(structure, SLAB_PANEL_DEFAULTS).filter((p) => p.footprint)
    expect(panels.length).toBeGreaterThan(1)
    for (const p of panels) for (const r of p.footprint!) {
      expect(r[0]).toBeGreaterThanOrEqual(p.aabb[0] - 1e-9)
      expect(r[1]).toBeGreaterThanOrEqual(p.aabb[1] - 1e-9)
      expect(r[2]).toBeLessThanOrEqual(p.aabb[2] + 1e-9)
      expect(r[3]).toBeLessThanOrEqual(p.aabb[3] + 1e-9)
    }
    for (const a of panels) for (const b of panels) {
      if (a === b || a.slab !== b.slab) continue
      for (const ra of a.footprint!) for (const rb of b.footprint!) {
        const overlap = Math.max(0, Math.min(ra[2], rb[2]) - Math.max(ra[0], rb[0])) * Math.max(0, Math.min(ra[3], rb[3]) - Math.max(ra[1], rb[1]))
        expect(overlap, `${a.id} / ${b.id}`).toBeLessThan(1e-6)
      }
    }
  })
})
