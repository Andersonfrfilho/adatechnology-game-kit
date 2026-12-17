import { describe, expect, it } from 'vitest'

import { createDestruction, quat, rotateVec, vec } from '../src'
import type { DestructionEvent, PartSpec, Vec3 } from '../src'

/**
 * The concrete a bar of a spun pole still grips is the wall round that bar: the pole is a tube (CLAUDE.md, postes ocos), its cage on the middle of the wall
 * (`ringBarRadius`), so a φ10 bar in a 50 mm wall has 20 mm of concrete on either face, over the least the norm asks of it: 15 mm over any bar (Neoenergia DIS-ETE-011
 * rev. 06, 4.3.5.1, after ABNT NBR 8451-1). A lump drawn thinner than that round its bar is not the concrete that was there: the old one, a square fitted across the
 * world's axes into the round and cut at the side of the block the world counts it in, left 2.5 to 9 mm. The drawing keeps `LUMP_INSET` (2 mm) off each face (CLAUDE.md §13).
 */
const NORM_COVER = 0.015
const DIAMETER = 0.01

const stretch = (i: number): PartSpec => ({
  id: `mast${i}`, material: 'concrete', shape: { kind: 'cylinder', radius: 0.208, height: 1.333 }, position: [0, 0.6665 + 1.333 * i, 0], ...(i === 0 ? { anchored: true } : {}),
  thickness: 0.05, fill: 0.4224, reinforcement: { material: 'steel', spacing: 0.1, diameter: DIAMETER }, units: { size: [0.05, 0.05, 0.05], bond: 'stack', mortar: 'concrete' }, structure: { role: 'column' },
})

type Expose = Extract<DestructionEvent, { type: 'expose' }>

describe('a lump on a spun pole’s bar keeps the cover the pole is cast with', () => {
  it('has at least the 15 mm of NBR 8451-1 round its bar, across the wall and round it', () => {
    const world = createDestruction({ seed: 7 })
    world.add({ name: 'pole', fixed: true, parts: [0, 1, 2].map(stretch), joints: [1, 2].map((i) => ({ a: `mast${i}`, b: `mast${i - 1}`, kind: 'rebar' as const })) }, { id: 'pole' })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    const settle = (s: number): void => {
      for (let t = 0; t < s; t += 1 / 60) world.update(1 / 60)
    }
    settle(1)
    // the room's run at the exit of the street: 30 rifle rounds at chest height from 1 m
    for (let i = 0; i < 30; i++) world.shoot([0.04 * ((i % 5) - 2), 1.5 + 0.01 * (i % 3), -1], [0, 0, 1], 0.5 * 0.0097 * 850 * 850, 7.62, 'test', { penetration: { concrete: 120, steel: 5 } })
    settle(1)
    const last = new Map<string, Expose>()
    for (const e of events) if (e.type === 'expose') last.set(e.part, e)
    const lumps = [...last.values()].flatMap((e) => e.lumps ?? [])
    expect(lumps.length, 'no lump on the bars').toBeGreaterThan(0)
    for (const lump of lumps) {
      const back = quat.conjugate(lump.rotation)
      const [a, b] = lump.bar!.map((x) => rotateVec(back, vec.sub(x, lump.center))) as [Vec3, Vec3]
      const along = [0, 1, 2].reduce((best, k) => (Math.abs(b[k]! - a[k]!) > Math.abs(b[best]! - a[best]!) ? k : best), 0)
      const mid = vec.scale(vec.add(a, b), 0.5)
      const cover = Math.min(...[0, 1, 2].filter((k) => k !== along).map((k) => lump.size[k]! / 2 - Math.abs(mid[k]!))) - DIAMETER / 2
      expect(cover, `the lump at ${lump.center.map((v) => v.toFixed(3)).join(', ')}`).toBeGreaterThanOrEqual(NORM_COVER)
    }
  }, 60_000)
})
