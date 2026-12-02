import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent, Vec3 } from '../src'
import { ofType, wallWorld } from './wall-helpers'

const ROUND_556 = { energy: 1760, caliber: 5.56 }
const TOP = 0.15

/**
 * A foam cushion 0.6 x 0.15 x 0.6 m with a 2 mm fabric cover on every face, lying with its top at y = 0.15. Its hp is raised so ten rounds find it
 * whole: what is measured is the cover, not how many rounds the foam itself takes (1.6 kg of foam has 24 hp from `hpPerKg`).
 */
const cushion = (): DestructibleSpec => ({
  name: 'cushion',
  parts: [{
    id: 'cushion', material: 'foam', shape: { kind: 'box', size: [0.6, 0.15, 0.6] }, position: [0, 0.075, 0], hp: 1000,
    layers: [{ material: 'fabric', thickness: 0.002, faces: 'all' }],
  }],
})

const cushionWorld = () => {
  const world = createDestruction({ seed: 7 })
  const objectId = world.add(cushion())
  const events: DestructionEvent[] = []
  world.on('*', (event) => events.push(event))
  return { world, objectId, events }
}

/** Spalls of the cover whose centre lies on the plane `axis = at` (a face of the cushion). */
const coverSpallsOn = (events: readonly DestructionEvent[], axis: number, at: number) =>
  ofType(events, 'spall').filter((e) => e.layer === 0 && Math.abs(e.point[axis]! - at) < 0.01)

describe('a cloth cover tears further where rounds land on its tear', () => {
  it('one 5.56 round makes one small spall of the cover where it enters', () => {
    const c = cushionWorld()
    c.world.shoot([0, 2, 0], [0, -1, 0], ROUND_556.energy, ROUND_556.caliber)
    const top = coverSpallsOn(c.events, 1, TOP)
    expect(top).toHaveLength(1)
    expect(top[0]!.area).toBeGreaterThan(0)
    expect(top[0]!.area).toBeLessThan(0.01)
  })

  it('a round tears the cloth about its own width, wider for a wider round, and the coat of the spall is the cloth', () => {
    const torn = (caliber: number) => {
      const c = cushionWorld()
      c.world.shoot([0, 2, 0], [0, -1, 0], ROUND_556.energy, caliber)
      const spall = coverSpallsOn(c.events, 1, TOP)[0]!
      return { area: spall.area, coat: c.world.layers(spall.object, spall.part)[spall.layer]!.material }
    }
    const small = torn(5.56)
    const big = torn(9)
    expect(small.coat).toBe('fabric')
    const radius = (e: { area: number }) => Math.sqrt(e.area / Math.PI)
    // a hole a little wider than the round, not the 3 cm crater a round flakes off plaster
    expect(radius(small)).toBeLessThan(0.01)
    expect(radius(small)).toBeGreaterThan(0.00556 / 2)
    expect(radius(big) / radius(small)).toBeCloseTo(9 / 5.56, 2)
  })

  it('ten rounds within 3 cm grow the torn area of the cover, every round, to several times the first', () => {
    const c = cushionWorld()
    const offsets: Vec3[] = [[0, 0, 0], [0.01, 0, 0], [-0.01, 0, 0.01], [0.02, 0, -0.01], [0, 0, 0.02], [-0.02, 0, -0.02], [0.03, 0, 0], [0, 0, -0.03], [-0.03, 0, 0], [0.02, 0, 0.02]]
    for (const [x, , z] of offsets) c.world.shoot([x, 2, z], [0, -1, 0], ROUND_556.energy, ROUND_556.caliber)
    const areas = coverSpallsOn(c.events, 1, TOP).map((e) => e.area)
    expect(areas).toHaveLength(offsets.length)
    for (let i = 1; i < areas.length; i++) expect(areas[i]!).toBeGreaterThan(areas[i - 1]!)
    expect(areas.at(-1)!).toBeGreaterThan(4 * areas[0]!)
    // never past the face the cover is on
    expect(areas.at(-1)!).toBeLessThanOrEqual(0.6 * 0.6)
  })

  it('a round on the front face (across a thick axis, not the thin one) spalls the cover there', () => {
    const c = cushionWorld()
    c.world.shoot([0, 0.075, 2], [0, 0, -1], ROUND_556.energy, ROUND_556.caliber)
    const front = coverSpallsOn(c.events, 2, 0.3)
    expect(front).toHaveLength(1)
    expect(front[0]!.point[2]).toBeCloseTo(0.3, 2)
    // the renderer is told the face: it is not one across the thin axis it would find from the drawn box
    expect(front[0]!.normal!.map((x) => Math.round(x * 1e6) / 1e6)).toEqual([0, 0, 1])
  })

  it('plaster on a brick wall does not tear: rounds on its spall leave the patch as it was', () => {
    const w = wallWorld('brick_wall_plastered', { breach: { chipEnergy: 0 } })
    for (let i = 0; i < 10; i++) w.world.shoot([0.005 * (i % 3), 1, 3], [0, 0, -1], 300, 9)
    const front = ofType(w.events, 'spall').filter((e) => e.layer === 0 && e.point[2] > 0)
    expect(front).toHaveLength(1)
  })
})
