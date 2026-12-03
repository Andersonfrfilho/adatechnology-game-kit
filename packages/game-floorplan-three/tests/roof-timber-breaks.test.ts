import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionEvent } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import { ROOF_FRAMING_CELL } from '../src/construction-stages/roof-framing-cells'
import { houseOf, planOf } from './helpers/houses'

/** single_storey_a seed 1 at the last construction level, in a destruction world: the house of the sala-casas room. */
function stagedHouse() {
  const world = createDestruction({ seed: 3 })
  const { house } = houseOf(planOf('single_storey_a', 1), { destruction: world }, { quality: 'game', constructionStages: true, constructionLevel: 8 })
  const d = house.destruction
  d.activate()
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const cells = house.structure.parts.filter((p) => p.id.startsWith('roof_framing:'))
  return { world, d, events, cells, house }
}

type Box = { readonly aabb: readonly number[]; readonly y0: number; readonly y1: number }

const middleOf = (p: Box): [number, number, number] => [(p.aabb[0]! + p.aabb[2]!) / 2, (p.y0 + p.y1) / 2, (p.aabb[1]! + p.aabb[3]!) / 2]

/** Whether two stretches touch in plan (neighbours on the grid). */
const touch = (a: Box, b: Box): boolean => a.aabb[0]! <= b.aabb[2]! && b.aabb[0]! <= a.aabb[2]! && a.aabb[1]! <= b.aabb[3]! && b.aabb[1]! <= a.aabb[3]!

describe('the roof timber (construction stages) is wood that breaks where it is hit', () => {
  it('is cut into stretches of pine, each held by the wall it lies over or nailed to the stretch toward it', () => {
    const { cells, house } = stagedHouse()
    expect(cells.length).toBeGreaterThan(6)
    for (const cell of cells) {
      expect(cell.material, cell.id).toBe('wood_soft')
      expect(Math.max(cell.aabb[2]! - cell.aabb[0]!, cell.aabb[3]! - cell.aabb[1]!), cell.id).toBeLessThan(ROOF_FRAMING_CELL * 2)
      expect(house.structure.supports.some((s) => s.part === cell.id), `${cell.id} is held`).toBe(true)
    }
    expect(house.structure.supports.some((s) => s.part.startsWith('roof_framing:') && s.on.startsWith('roof_framing:')), 'stretches nailed to one another').toBe(true)
  })

  it('a blast on the roof splinters the timber round it into wood, and leaves the far stretches standing', () => {
    const { world, d, events, cells } = stagedHouse()
    const hit = cells.find((c) => cells.some((o) => o !== c && touch(o, c)))
    expect(hit).toBeDefined()
    if (!hit) return
    const point = middleOf(hit)
    point[1] = hit.y1 + 0.3
    for (let i = 0; i < 6 && world.part(d.id!, hit.id)?.status !== 'broken'; i++) world.explode(point, 2e6, 4, 'test')
    expect(world.part(d.id!, hit.id)?.status).toBe('broken')
    const broke = events.find((e) => e.type === 'fracture' && e.part === hit.id)
    const splinters = broke?.type === 'fracture' ? broke.fragments : []
    expect(splinters.length, 'splinters').toBeGreaterThan(3)
    for (const f of splinters) expect(f.material).toBe('wood_soft')
    const far = cells.filter((c) => Math.hypot(middleOf(c)[0] - point[0], middleOf(c)[2] - point[2]) > 7)
    expect(far.length).toBeGreaterThan(0)
    for (const c of far) expect(world.part(d.id!, c.id)?.status, c.id).not.toBe('broken')
  })

  it('a stretch nailed to a broken one has nothing holding it and comes down', () => {
    const { world, d, events, house } = stagedHouse()
    const nailed = house.structure.supports.find((s) => s.part.startsWith('roof_framing:') && s.on.startsWith('roof_framing:'))
    const holder = nailed && house.structure.parts.find((p) => p.id === nailed.on)
    expect(holder).toBeDefined()
    if (!nailed || !holder) return
    const point = middleOf(holder)
    point[1] = holder.y1 + 0.2
    // the stretch it is nailed to is smashed (as `house.damage` breaks a piece), and the roof members it lies on (the plan's rafters and purlins round it)
    const cell = house.structure.parts.find((p) => p.id === nailed.part)!
    const under = house.structure.parts.filter((p) => p !== cell && /^(rafter|purlin|truss|ridge|hip)/.test(p.id) && touch(p, cell) && p.y0 <= cell.y1 && p.y1 >= cell.y0)
    for (const p of [holder, ...under]) d.strike(p.id, null, 'strike', 1e6, { hpMax: 1 })
    expect(world.part(d.id!, holder.id)?.status).toBe('broken')
    for (let i = 0; i < 120; i++) world.update(1 / 60)
    const status = world.part(d.id!, nailed.part)?.status
    const moved = events.some((e) => (e.type === 'detach' && e.parts.includes(nailed.part)) || (e.type === 'collapse' && 'part' in e && e.part === nailed.part))
    expect(status, 'the nailed stretch is a part of the house').toBeDefined()
    expect(status === 'loose' || status === 'broken' || moved, `${nailed.part} after ${holder.id} broke: ${status}`).toBe(true)
  })
})
