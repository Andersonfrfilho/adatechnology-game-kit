import { describe, expect, it } from 'vitest'
import { MATERIALS } from '@adatechnology/game-destruction'
import type { MaterialTrickle, Vec3 } from '@adatechnology/game-destruction'
import type { VfxWorld } from '@adatechnology/game-vfx'
import { Trickles } from '../src/trickle'

interface Burst {
  kind: string
  point: Vec3
  color: number | undefined
}

const fakeVfx = (bursts: Burst[]): VfxWorld =>
  ({ burst: (kind: string, point: Vec3, _normal: Vec3, _count: number, _speed?: number, options?: { color?: number }) => bursts.push({ kind, point, color: options?.color }) }) as unknown as VfxWorld

const trickleOf = (id: string): MaterialTrickle => {
  const trickle = MATERIALS.find((m) => m.id === id)?.trickle
  if (!trickle) throw new Error(`${id} has no trickle`)
  return trickle
}

const always = (trickle: MaterialTrickle): MaterialTrickle => ({ ...trickle, chance: 1 })
const spot = (trickle: MaterialTrickle, point: Vec3 = [0, 1, 0]) => ({ home: 'wall', point, normal: [0, 0, 1] as Vec3, spread: 0.02, trickle })

describe('what keeps falling from a damaged spot (MaterialDef.trickle)', () => {
  it('brick, concrete, plaster and wood say what falls from them, for 2 to 5 seconds', () => {
    expect(trickleOf('brick').streams.map((s) => s.debris)).toEqual(['chips', 'dust'])
    expect(trickleOf('concrete').streams.map((s) => s.debris)).toEqual(['dust', 'chips'])
    expect(trickleOf('plaster').streams[0].debris).toBe('ash')
    expect(trickleOf('wood_soft').streams.map((s) => s.debris)).toEqual(['dust'])
    for (const id of ['brick', 'concrete', 'plaster', 'wood_soft', 'mdf']) {
      const [shortest, longest] = trickleOf(id).seconds
      expect(shortest).toBeGreaterThanOrEqual(2)
      expect(longest).toBeLessThanOrEqual(5)
      expect(trickleOf(id).chance).toBeLessThan(1)
    }
    expect(MATERIALS.find((m) => m.id === 'steel')?.trickle).toBeUndefined()
  })

  it('a spot of brick lets red crumbs and mortar dust fall, fewer as it ages, and stops at the end of its life', () => {
    const bursts: Burst[] = []
    const t = new Trickles(fakeVfx(bursts), () => 0.5)
    expect(t.add(spot(always(trickleOf('brick'))))).toBe(true)
    const counts: number[] = []
    for (let s = 0; s < 6; s++) {
      const before = bursts.length
      for (let f = 0; f < 60; f++) t.update(1 / 60)
      counts.push(bursts.length - before)
    }
    expect(counts[0]).toBeGreaterThan(counts[2])
    expect(counts[4]).toBe(0)
    expect(counts[5]).toBe(0)
    expect(t.count).toBe(0)
    expect(new Set(bursts.map((b) => b.color))).toEqual(new Set(trickleOf('brick').streams.map((s) => s.color)))
    // they fall from the edge of the spot, a little out of the wall
    for (const b of bursts) expect(Math.hypot(b.point[0], b.point[1] - 1)).toBeLessThanOrEqual(0.0201)
    for (const b of bursts) expect(b.point[2]).toBeGreaterThan(0)
  })

  it('only some spots crumble: the chance of the material decides', () => {
    let roll = 0
    const t = new Trickles(fakeVfx([]), () => (roll = (roll + 0.37) % 1))
    let started = 0
    for (let i = 0; i < 100; i++) if (t.add(spot(trickleOf('concrete'), [i, 1, 0]))) started++
    expect(started).toBeGreaterThan(0)
    expect(started).toBeLessThanOrEqual(12)
    t.clear()
    expect(t.count).toBe(0)
  })

  it('keeps to its ceilings: spots at once, particles a frame, and one spot for hits close together', () => {
    const bursts: Burst[] = []
    const t = new Trickles(fakeVfx(bursts), () => 0.1, { spots: 4, perFrame: 3 })
    for (let i = 0; i < 10; i++) t.add(spot(always(trickleOf('brick')), [i, 1, 0]))
    expect(t.count).toBe(4)
    // a second hit beside a crumbling spot joins it
    t.clear()
    expect(t.add(spot(always(trickleOf('brick')), [0, 1, 0]))).toBe(true)
    expect(t.add(spot(always(trickleOf('brick')), [0.05, 1, 0]))).toBe(false)
    for (let i = 1; i < 4; i++) t.add(spot(always(trickleOf('brick')), [i, 1, 0]))
    let worst = 0
    for (let f = 0; f < 240; f++) {
      const before = bursts.length
      t.update(1 / 10)
      worst = Math.max(worst, bursts.length - before)
    }
    expect(worst).toBeLessThanOrEqual(3)
  })

  it('forgets the spots of an object taken away', () => {
    const t = new Trickles(fakeVfx([]), () => 0.1)
    t.add(spot(always(trickleOf('plaster'))))
    t.add({ ...spot(always(trickleOf('plaster')), [3, 1, 0]), home: 'other' })
    t.drop('wall')
    expect(t.count).toBe(1)
  })
})
