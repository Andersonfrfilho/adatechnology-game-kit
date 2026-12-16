import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { composeCityNetworks, generateNetworks, powerOutageOf } from '@adatechnology/game-urban/networks'
import type { CityPlanInput } from '@adatechnology/game-urban'

import { createStreetUnderground } from '../src'
import type { GroundBlow } from '../src'

const PLAN: CityPlanInput = {
  id: 'underground_test',
  scale: 'town',
  size: [300, 300],
  districts: [{ id: 'periphery', kind: 'residential_popular', rect: [-150, -150, 150, 150] }],
  lines: [{ id: 'main_street', kind: 'street', width: 10, points: [[-60, 0], [60, 0]] }],
}
const generated = generateNetworks({ plan: PLAN, lots: [{ id: 'lot_a', rect: [-6, -32.5, 6, -7.5] }], seed: 3 })

/** A world port that records what the street asks of it. */
function port() {
  const handlers = new Set<(blow: GroundBlow) => void>()
  const calls = { taps: [] as string[], removed: [] as string[], holes: 0, lids: [] as string[], bursts: 0 }
  const world = {
    onBlow: (handler: (blow: GroundBlow) => void) => (handlers.add(handler), () => void handlers.delete(handler)),
    fluids: { addTap: (spec: { id: string }) => (calls.taps.push(spec.id), spec.id), removeTap: (id: string) => void calls.removed.push(id), setTap: () => undefined },
    openHole: () => void calls.holes++,
    destruction: { world: { add: (_spec: never, options: { id: string }) => void calls.lids.push(options.id), remove: () => undefined }, renderer: { bind: () => undefined, unbind: () => undefined, makePiece: () => undefined } },
    burst: () => void calls.bursts++,
  }
  return { world, calls, blow: (blow: GroundBlow) => handlers.forEach((handler) => handler(blow)) }
}

describe('the underground of a street on any page', () => {
  it('breaks the pipe a blow reaches, leaks into the crater, throws a cover and cuts the water downstream, all through the page port', () => {
    const { world, calls, blow } = port()
    const water: string[] = []
    const underground = createStreetUnderground({ THREE, scene: new THREE.Group(), generated, world, isRaining: () => false, houses: { setLotWater: (lot, on) => (water.push(`${lot}:${on}`), true), setLotGrid: () => true } })
    const pipe = underground.sewers.buried.pipes.find((entry) => entry.kind === 'water_main')!
    blow({ point: [(pipe.from[0] + pipe.to[0]) / 2, 0, (pipe.from[2] + pipe.to[2]) / 2], radius: 1.6, totalDepth: pipe.ground[0] - Math.min(pipe.from[1], pipe.to[1]) + 1 })
    expect(calls.taps).toContain(`leak:${pipe.id}`)
    expect(underground.leaks.running.length).toBeGreaterThan(0)
    expect(underground.sewers.breaches).toHaveLength(1)
    const cover = underground.sewers.surface.pieces.find((piece) => piece.shaft !== undefined && !piece.solid)!
    blow({ point: [cover.at[0], 0, cover.at[2]], radius: 1.5, totalDepth: 2.5 })
    expect(calls.holes).toBeGreaterThan(0)
    expect(underground.leaks.lids).toEqual(calls.lids)
    for (let t = 0; t < 4000; t += 1) underground.leaks.step(1)
    expect(underground.leaks.running).toHaveLength(0)
    underground.dispose()
  })

  it('hands each cut duct to the street grid when there is one, which alone darkens the houses and mends them on reset', () => {
    // a centre with its power underground: the lot is fed through buried ducts
    const buried = composeCityNetworks({ plan: { ...PLAN, districts: [{ id: 'centre', kind: 'commercial_center', rect: [-150, -150, 150, 150] }] }, lots: [{ id: 'lot_a', rect: [-6, -32.5, 6, -7.5] }], seed: 3, power: { districts: { centre: 'underground' } } })
    const { world, blow } = port()
    const grid = { cut: [] as string[], mended: [] as string[] }
    const lots: string[] = []
    const lamps: string[] = []
    const underground = createStreetUnderground({
      THREE,
      scene: new THREE.Group(),
      generated: buried,
      world,
      isRaining: () => false,
      houses: { setLotWater: () => true, setLotGrid: (lot, on) => (lots.push(`${lot}:${on}`), true) },
      lamps: { setLampsPowered: (ids, on) => void lamps.push(...ids.map((id) => `${id}:${on}`)) },
      power: { severEdge: (id) => void grid.cut.push(id), mendEdge: (id) => void grid.mended.push(id) },
    })
    const duct = underground.sewers.buried.pipes.find((pipe) => pipe.kind === 'lv_duct' && (powerOutageOf(buried.networks, { before: [], after: [pipe.id] })?.lots ?? []).includes('lot_a'))!
    blow({ point: [(duct.from[0] + duct.to[0]) / 2, 0, (duct.from[2] + duct.to[2]) / 2], radius: 1.6, totalDepth: duct.ground[0] - Math.min(duct.from[1], duct.to[1]) + 1 })
    expect(grid.cut).toContain(duct.id)
    // the grid decides: the leaks leave the houses and the lamps alone, and only tell what the blow did
    expect(lots).toEqual([])
    expect(lamps).toEqual([])
    expect(underground.leaks.darkLots.size).toBe(0)
    expect(underground.leaks.events.some((event) => event.type === 'network_outage' && event.outage.network === 'power')).toBe(true)
    underground.leaks.reset()
    expect(grid.mended).toEqual(grid.cut)
    expect(lots).toEqual([])
    underground.dispose()
  })
})
