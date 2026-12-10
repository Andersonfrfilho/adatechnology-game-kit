import { describe, expect, it } from 'vitest'
import { createDestruction, fineFuelBurnFraction } from '../src'

const LEAVES = { thicknessM: 0.0003, particleKgM3: 700 }

describe('fine fuel burns over its flame residence time', () => {
  it('a loose bed of thin fuel burns out near the residence time Anderson measured (384/sigma min)', () => {
    // 0.3 mm blades: sigma = 2 / 0.0003 m^-1 = 2032 ft^-1, residence 384 / 2032 min = 11.3 s
    const residence = (384 / ((2 / 0.0003) * 0.3048)) * 60
    const litter = 1 / fineFuelBurnFraction({ fine: LEAVES, mass: 4.6, volume: 1, density: 150 })
    const crown = 1 / fineFuelBurnFraction({ fine: LEAVES, mass: 8.6, volume: 21.5, density: 150 })
    expect(litter).toBeGreaterThan(residence * 0.5)
    expect(litter).toBeLessThan(residence * 2)
    // a crown is looser than the optimum packing: it burns somewhat slower than litter
    expect(crown).toBeGreaterThan(litter)
    expect(crown).toBeLessThan(residence * 3)
  })

  it('a packed bed (a book, a folded cloth) chokes: nearly nothing burns through it', () => {
    expect(fineFuelBurnFraction({ fine: { thicknessM: 0.0001 }, mass: 700, volume: 1, density: 700 })).toBeLessThan(1e-9)
    expect(fineFuelBurnFraction({ fine: { thicknessM: 0.0005 }, mass: 0, volume: 1, density: 400 })).toBe(0)
  })

  it('a crown of real-mass leaves burns for seconds and heats the wood it hangs on past 150 C', () => {
    const w = createDestruction()
    const id = w.add({
      parts: [
        { id: 'crown', material: 'foliage', mass: 8.6, shape: { kind: 'sphere', radius: 1.73 }, position: [0, 3, 0] },
        { id: 'trunk', material: 'green_wood', shape: { kind: 'cylinder', radius: 0.1, height: 2 }, position: [0, 1, 0] },
      ],
      joints: [{ a: 'crown', b: 'trunk', kind: 'glue' }],
    })
    w.hit(id, { type: 'fire', point: [0, 3, 0], temperature: 1000, radius: 0.5, duration: 1 })
    expect(w.part(id, 'crown')!.burning).toBe(true)
    let seconds = 0
    let peak = 0
    for (; seconds < 120 && w.part(id, 'crown')!.burning; seconds += 0.1) {
      w.update(0.1)
      peak = Math.max(peak, w.part(id, 'trunk')!.temperature)
    }
    expect(seconds).toBeGreaterThan(8)
    expect(seconds).toBeLessThan(30)
    expect(peak).toBeGreaterThan(150)
  })
})
