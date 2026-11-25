import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createStreetParking, createStreetRunoff } from '../src'

const FRAME = { x0: 0, x1: 80, axisZ: 0, halfRoad: 5, sidewalk: 1.8 } as const

describe('a street composed from its parts', () => {
  it('runs the rain of one street: no water while dry, every litre accounted for, the ground wet and mirroring what the weather says', () => {
    const wet = { value: 0 }
    const sky = { value: 1 }
    const run = createStreetRunoff({ THREE, scene: new THREE.Group(), frame: FRAME, inlets: [[20.5, -5.2], [60.5, 5.2]], downspouts: [{ at: [30, -6], area: 70 }], wet, sky })
    for (let t = 0; t < 30; t += 0.25) run.step(0.25, 0, 0, 1)
    expect(run.state.balance()).toEqual({ fallen: 0, taken: 0, stored: 0, evaporated: 0 })
    for (let t = 0; t < 120; t += 0.25) run.step(0.25, 40, 0.8, 0.3)
    const { fallen, taken, stored, evaporated } = run.state.balance()
    expect(taken).toBeGreaterThan(0)
    expect(taken + stored + evaporated).toBeCloseTo(fallen, 0)
    expect(wet.value).toBe(0.8)
    expect(sky.value).toBe(0.3)
    run.dispose()
  })

  it('parks along one street: bays that break no rule, ramps at the driveways, cars by seed from the lent vehicles', () => {
    const built: string[] = []
    const params = {
      THREE,
      scene: new THREE.Group(),
      frame: FRAME,
      inlets: [[20.5, -5.2]] as const,
      driveways: [{ x0: 40, x1: 43.6, side: 0 as const }],
      vehicles: { build: (ref: string) => (built.push(ref), { group: new THREE.Group() }) },
      mix: [{ ref: 'a', weight: 3 }, { ref: 'b', weight: 1 }],
      seed: 4,
    }
    const parking = createStreetParking(params)
    expect(parking.bays.length).toBeGreaterThan(4)
    expect(parking.violations).toEqual([])
    expect(parking.bays.some((bay) => bay.side === 0 && bay.x0 < 43.6 && bay.x1 > 40)).toBe(false)
    expect(parking.carsRoot?.children.length).toBe(parking.cars.length)
    expect(built.every((ref) => ref === 'a' || ref === 'b')).toBe(true)
    expect(createStreetParking({ ...params, scene: new THREE.Group() }).cars).toEqual(parking.cars)
    expect(createStreetParking({ THREE, scene: new THREE.Group(), frame: FRAME, inlets: [], driveways: [], seed: 4 }).cars).toEqual([])
  })
})
