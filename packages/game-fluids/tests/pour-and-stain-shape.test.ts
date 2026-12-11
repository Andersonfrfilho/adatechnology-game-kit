import { describe, expect, it } from 'vitest'
import { createFluids, LIQUIDS } from '../src/index'

describe('365 & 385: viscous pour stream and grounded non-circular stains', () => {
  it('365: pouring viscous paint produces a continuous stream (thin === false), while a tiny water leak stays thin', () => {
    const world = createFluids({ seed: 1 })
    const can = world.addContainer(
      {
        id: 'paint_can',
        capacity: 1,
        liters: 0.4,
        liquid: 'paint',
        shape: { kind: 'cylinder', radius: 0.05, height: 0.14 },
        opening: 0.015,
      },
      { position: [0, 1.2, 0] },
    )
    // Tilt 92 deg around X (gentle pour, rate < 0.04 L/s)
    const angle = (92 * Math.PI) / 180
    world.setTransform(can, [0, 1.2, 0], [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)])
    for (let i = 0; i < 10; i++) world.update(0.05)

    const streams = world.streams()
    expect(streams.length).toBeGreaterThan(0)
    expect(streams[0].liquid).toBe('paint')
    expect(streams[0].rate).toBeLessThan(0.04)
    expect(streams[0].thin).toBe(false)

    // Tiny water leak still renders as thin drops
    const bottle = world.addContainer(
      { id: 'water_bottle', capacity: 1, liters: 0.8, liquid: 'water', shape: { kind: 'cylinder', radius: 0.04, height: 0.2 }, opening: 0.015 },
      { position: [2, 1.2, 0] },
    )
    world.puncture(bottle, [0.04, 0.05, 0], [1, 0, 0], 0.003)
    for (let i = 0; i < 10; i++) world.update(0.05)
    const leak = world.streams().find((s) => s.container === bottle)
    expect(leak).toBeDefined()
    expect(leak!.thin).toBe(true)
  })

  it('385: stains are never uniform circles and never overhang past a raised surface edge into mid-air', () => {
    const world = createFluids({ seed: 7 })
    world.addSurface({ id: 'table', point: [0, 1, 0], normal: [0, 1, 0], halfSize: [0.2, 0.2], porosity: 0 })

    // Small splash of every liquid (including viscous paint/oil/honey) must not be a perfect circle
    for (const def of LIQUIDS) {
      const w = createFluids({ seed: 7 })
      w.splash(def.id, [0, 0.1, 0], 0.005)
      const s = w.stains()[0]
      expect(s, def.id).toBeDefined()
      const spread = Math.max(...s.front) - Math.min(...s.front)
      expect(spread, `${def.id} front should not be circular`).toBeGreaterThan(1e-4)
    }

    // Splash near the +X edge of a raised table (x = 0.18, halfSize = 0.20) must not overhang into air
    world.splash('paint', [0.18, 1.0, 0], 0.15)
    world.update(0.05)
    const tableStain = world.stains().find((s) => s.surface === 'table')
    expect(tableStain).toBeDefined()
    for (let i = 0; i < tableStain!.front.length; i++) {
      const a = (i / tableStain!.front.length) * Math.PI * 2
      const wx = tableStain!.center[0] + Math.cos(a) * tableStain!.front[i]
      const wz = tableStain!.center[2] + Math.sin(a) * tableStain!.front[i]
      expect(Math.abs(wx)).toBeLessThanOrEqual(0.2001)
      expect(Math.abs(wz)).toBeLessThanOrEqual(0.2001)
    }
  })
})
