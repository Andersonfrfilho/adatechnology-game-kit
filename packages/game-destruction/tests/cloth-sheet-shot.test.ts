import { describe, expect, it } from 'vitest'
import { createDestruction, MATERIALS } from '../src'
import type { DestructionEvent } from '../src'

/**
 * A round through a sheet of a material that stretches before it tears (cloth, leather, rubber: `MaterialDef.elongation`) parts its fibres around it and goes on: the
 * sheet keeps the hole and takes only the work of crossing it, never the round's whole energy (docs/checklist-ajustes.md §8.4, "tapete: o tiro desfaz o tapete em
 * pedaços"). In the old code a rug of 12 mm cloth took the 2 500 J of every rifle round in its hit points and came apart in a grid of 24 scraps after eight of them.
 * The class: every sheet of a material that stretches, whatever piece it is part of; paper, which bursts (`paper-stack.test.ts`), keeps its rule.
 */
/** `ROUND_PASS_ELONGATION` of the world. */
const ROUND_PASS_ELONGATION = 0.1
const fractured = (events: readonly DestructionEvent[]): boolean => events.some((event) => event.type === 'fracture')
const STRETCHES = MATERIALS.filter((material) => material.fracture === 'tear' && (material.elongation ?? 0) >= ROUND_PASS_ELONGATION).map((material) => material.id)

describe('a round through a sheet that stretches holes it and goes on', () => {
  it('cloth, leather and rubber stretch before they tear; paper does not', () => {
    expect(STRETCHES).toEqual(expect.arrayContaining(['fabric', 'leather', 'rubber']))
    expect(STRETCHES).not.toContain('paper')
  })

  it.each(STRETCHES)('a sheet of %s the size of a rug takes 40 rifle rounds as 40 holes and stays one sheet', (material) => {
    const world = createDestruction()
    const id = world.add({ parts: [{ id: 'sheet', material, shape: { kind: 'box', size: [2.4, 0.012, 1.7] }, position: [0, 0.006, 0] }] })
    const events: DestructionEvent[] = []
    let holes = 0
    for (let i = 0; i < 40; i++) {
      const x = -0.8 + (i % 8) * 0.2
      const z = -0.5 + Math.floor(i / 8) * 0.2
      const result = world.hit(id, { type: 'ballistic', point: [x, 0.012, z], direction: [0, -1, 0], energy: 2500, caliber: 7.62 })
      events.push(...result.events)
      if (result.events.some((event) => event.type === 'hole')) holes++
      // the round keeps nearly all its energy: it gives the sheet nearly none of its push either
      if (result.penetrated) expect(result.exitEnergy).toBeGreaterThan(2500 * 0.9)
    }
    expect(holes).toBe(40)
    expect(fractured(events)).toBe(false)
    expect(world.state(id)!.parts[0]!.status).not.toBe('broken')
  })
})
