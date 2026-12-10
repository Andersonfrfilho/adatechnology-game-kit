import { describe, expect, it } from 'vitest'
import type { ParticleEffectRequest } from '../src'
import { buildVehicleItem, cabinEnclosure, createVehicleDestructible } from '../src'
import { makeKit } from './helpers/kit'

/**
 * The upholstery burns. The seats (cloth over foam) and the dashboard (plastic) had no ignition temperature, so a car on fire kept its seats whole and
 * nothing ever gave smoke off inside the cabin. Now they catch at their material's temperature (cloth 230 °C, plastic 400 °C), the seat burns the share
 * of it that is not its steel frame, and its smoke is born inside the cabin, which is a closed space to the host's smoke (`cabinEnclosure`).
 */
type Ticking = { _: { tickEmit(c: unknown, dt: number): void } }

function car() {
  const requests: ParticleEffectRequest[] = []
  const kit = makeKit({ effects: () => ({ play: (request: ParticleEffectRequest) => void requests.push(request) }) })
  const item = buildVehicleItem(kit, 'proto')
  const d = createVehicleDestructible(kit, item.vehicle, { id: 'proto_cabin', frame: item.root })
  const heat = (part: string, temperature: number, times: number): void => {
    for (let k = 0; k < times; k++) {
      d.hit({ type: 'fire', point: d.partWorldCenter(part), part, temperature, radius: 0.12, duration: 0.1 })
      d.update!(1 / 30)
    }
  }
  const tick = (seconds: number): void => {
    for (let k = 0; k < seconds * 30; k++) (kit as unknown as Ticking)._.tickEmit(d.vehicle, 1 / 30)
  }
  return { requests, d, heat, tick }
}

describe('the upholstery burns', () => {
  it('a flame held on the seats lights them, and one too cold for cloth does not', () => {
    const cold = car()
    cold.heat('seats', 180, 120)
    expect(cold.d.status().burning).not.toContain('seats')
    const hot = car()
    hot.heat('seats', 900, 120)
    expect(hot.d.status().burning).toContain('seats')
  })

  it('the dashboard takes more heat than the seats before it catches', () => {
    const warm = car()
    warm.heat('dashboard', 320, 200)
    expect(warm.d.status().burning).not.toContain('dashboard')
    const hot = car()
    hot.heat('dashboard', 900, 200)
    expect(hot.d.status().burning).toContain('dashboard')
  })

  it('the smoke of the burning seats is born inside the cabin', () => {
    const c = car()
    c.heat('seats', 900, 120)
    const cabin = cabinEnclosure(c.d)!
    expect(cabin).toBeTruthy()
    c.tick(3)
    const inside = c.requests.filter((r) => r.point.every((v, a) => Math.abs(v - cabin.center[a]!) <= cabin.halfSize[a]!))
    expect(inside.length).toBeGreaterThan(0)
    expect(inside.every((r) => r.effect === 'volumetric_smoke' || r.effect === 'volumetric_fire')).toBe(true)
  })
})
