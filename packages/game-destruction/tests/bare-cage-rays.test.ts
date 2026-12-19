import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent, Vec3 } from '../src'

const RPG = { energy: 200000 }

/** A column on its footing whose concrete an RPG-7 strips (`PartState.stripped`): what is left standing is its cage of bars. */
const strippedColumn = () => {
  const world = createDestruction({ seed: 5 })
  const spec: DestructibleSpec = {
    parts: [
      { id: 'f', material: 'concrete', shape: { kind: 'box', size: [0.8, 0.3, 0.8] }, position: [0, -0.15, 0], structure: { role: 'foundation' } },
      {
        id: 'col', material: 'concrete', shape: { kind: 'box', size: [0.3, 3, 0.3] }, position: [0, 1.5, 0], structure: { role: 'column' },
        reinforcement: { material: 'steel', spacing: 0.18, diameter: 0.008 }, breach: {},
      },
    ],
    joints: [{ a: 'col', b: 'f', kind: 'rebar', bears: 'a_on_b' }],
  }
  const id = world.add(spec)
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  world.hit(id, { type: 'explosive', point: [0, 1.5, 0.15], energy: RPG.energy, radius: 1.5 })
  // its long bars (the hoops around them lie flat, between the heights the rays cross)
  const bars = (events.flatMap((e) => (e.type === 'expose' && e.part === 'col' ? e.bars : [])) as [Vec3, Vec3][]).filter(([a, b]) => Math.abs(b[1] - a[1]) > 1)
  return { world, id, bars }
}

describe('a bare cage is met at its bars, never at the concrete that is gone', () => {
  it('a ray across the cage between its bars passes; one at a bar meets the bar; a box swept through the gap is not stopped', () => {
    const { world, id, bars } = strippedColumn()
    expect(world.part(id, 'col')!.stripped, 'the RPG-7 strips the column to its cage').toBe(true)
    const xs = [...new Set(bars.map(([a]) => Math.round(a[0] * 1000) / 1000))].sort((a, b) => a - b)
    expect(xs.length, 'the cage has bars on both sides').toBeGreaterThanOrEqual(2)
    // the widest gap between two bars, across the column at 1 m
    let gap = 0
    let widest = 0
    for (let i = 1; i < xs.length; i++) if (xs[i]! - xs[i - 1]! > widest) [widest, gap] = [xs[i]! - xs[i - 1]!, (xs[i]! + xs[i - 1]!) / 2]
    const through = world.raycast([gap, 1, -2], [0, 0, 1], 4)
    expect(through?.object === id ? through.part : null, 'between the bars nothing is there: the ray passes the column').toBe(null)
    const bar = bars.find(([a]) => Math.abs(a[0] - xs[0]!) < 1e-3)!
    const onBar = world.raycast([bar[0][0], 1, -2], [0, 0, 1], 4)
    expect(onBar?.part, 'at a bar the ray meets the bar').toBe('col')
    expect(Math.abs(onBar!.point[2] - Math.min(...bars.filter(([a]) => Math.abs(a[0] - xs[0]!) < 1e-3).map(([a]) => a[2]))), 'where the bar is, not the face the concrete had').toBeLessThan(0.02)
    const swept = world.sweepBox({ min: [gap - 0.01, 0.99, -1.01], max: [gap + 0.01, 1.01, -0.99] }, [0, 0, 1], 2)
    expect(swept?.object === id ? swept.part : null, 'a small body thrown through the gap is not stopped by air').toBe(null)
  })
})
