import { describe, expect, it } from 'vitest'

import { createDestruction, MATERIALS } from '../src'
import type { DestructionEvent, Fragment, Vec3 } from '../src'

/** One part of `material` (a cushion 60 x 15 x 60 cm, or a cloth 60 x 0.2 x 60 cm), the fragments its tears (`chip` with `torn`) threw. */
function torn(material: string, size: Vec3, blow: { type: 'slash' | 'ballistic'; energy: number; caliber?: number }): Fragment[] {
  const w = createDestruction({ seed: 7 })
  const id = w.add({ parts: [{ id: 'p', material, shape: { kind: 'box', size }, position: [0, size[1] / 2, 0] }] })
  const out: Fragment[] = []
  w.on('chip', (e: DestructionEvent) => {
    if (e.type === 'chip' && e.torn) out.push(...e.fragments)
  })
  w.hit(id, { type: blow.type, point: [0, size[1], 0], direction: [0, -1, 0], energy: blow.energy, radius: 0.02, ...(blow.caliber ? { caliber: blow.caliber } : {}) })
  return out
}

describe('upholstery by material (spec 022)', () => {
  it('a cut tears cloth in long strips as thin as the cloth', () => {
    const strips = torn('fabric', [0.6, 0.01, 0.6], { type: 'slash', energy: 90 })
    expect(strips.length).toBeGreaterThan(0)
    for (const f of strips) {
      const [t, w, l] = [...f.size].sort((a, b) => a - b)
      expect(f.shape).toBe('scrap')
      expect(t).toBeLessThanOrEqual(0.0015 + 1e-9)
      expect(l).toBeGreaterThan(2.5 * w!)
    }
  })

  it('a round into foam lets out a tuft of it (a lump), never a block', () => {
    const tufts = torn('foam', [0.6, 0.15, 0.6], { type: 'ballistic', energy: 1800, caliber: 5.56 })
    expect(tufts.length).toBeGreaterThan(0)
    for (const f of tufts) {
      expect(f.shape).toBe('chunk')
      expect(Math.max(...f.size)).toBeLessThan(0.05)
    }
  })

  it('ten rifle rounds through a foam cushion leave holes in it, never break it: foam is mostly air (`cellular`)', () => {
    const w = createDestruction({ seed: 3 })
    const id = w.add({ parts: [{ id: 'cushion', material: 'foam', shape: { kind: 'box', size: [0.6, 0.15, 0.6] }, position: [0, 0.075, 0] }] })
    for (let n = 0; n < 10; n++) w.hit(id, { type: 'ballistic', point: [0.01 * n, 0.15, 0], direction: [0, -1, 0], energy: 1800, caliber: 5.56 })
    expect(w.part(id, 'cushion')!.status).not.toBe('broken')
    expect(MATERIALS.find((m) => m.id === 'foam')!.cellular).toBe(true)
  })

  it('foam is yellow inside, melts in a fire and smokes black; spring steel bends and does not break', () => {
    const foam = MATERIALS.find((m) => m.id === 'foam')!
    expect(foam.visual?.innerColor).toBeDefined()
    expect(foam.thermal.meltC).toBeLessThan(foam.thermal.ignitionC! + 100)
    expect(foam.thermal.smoke).toBe('black')
    const spring = MATERIALS.find((m) => m.id === 'spring_steel')!
    expect(spring.fracture).toBe('none')
    expect(spring.bending?.yieldMPa).toBeGreaterThan(MATERIALS.find((m) => m.id === 'steel')!.bending!.yieldMPa!)
  })
})
