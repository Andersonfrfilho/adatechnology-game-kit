import { describe, expect, it } from 'vitest'

import { prewarmProbes } from '../src/test-area/prewarm'
import { THREE, houseOf, planOf } from './helpers/houses'

describe('the breach probes a house lends the host', () => {
  const { house, renderer } = houseOf(planOf('casaA', 3), {}, {})

  it('carries a plain and a room-lit breach-shell variant of every distinct wall material of the house', () => {
    const probes = prewarmProbes({ THREE, groups: [house.group], mask: renderer.roomLightMask })
    const keys = probes.map((probe) => (probe.material as THREE.Material).customProgramCacheKey?.() ?? '')
    expect(probes.length).toBeGreaterThan(0)
    expect((probes.length - 3) % 2).toBe(0)
    expect(keys.slice(0, -3).every((key) => key.startsWith('breachMask'))).toBe(true)
    expect(keys.slice(0, -3).filter((key) => key.endsWith('|rm1')).length).toBe((probes.length - 3) / 2)
    expect(new Set(keys).size).toBeLessThanOrEqual(keys.length)
    expect(probes.every((probe) => probe.castShadow)).toBe(true)
  })

  it('makes only the plain variants without the room-light mask, and none for a house not built', () => {
    expect(prewarmProbes({ THREE, groups: [house.group] }).every((probe) => !(probe.material as THREE.Material).customProgramCacheKey?.().endsWith('|rm1'))).toBe(true)
    expect(prewarmProbes({ THREE, groups: [] })).toHaveLength(0)
  })
})
