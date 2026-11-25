// @vitest-environment happy-dom
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { generateNetworks, surfacePiecesOf } from '@adatechnology/game-urban/networks'
import type { CityPlanInput } from '@adatechnology/game-urban'

import { attachStreet } from '../src/world'
import type { StreetSpec } from '../src/world'
import { makeWorld } from './world-helpers'

const PLAN: CityPlanInput = {
  id: 'minimal_host',
  scale: 'town',
  size: [300, 300],
  districts: [{ id: 'periphery', kind: 'residential_popular', rect: [-150, -150, 150, 150] }],
  lines: [{ id: 'main_street', kind: 'street', width: 10, points: [[-60, 0], [60, 0]] }],
}
const generated = generateNetworks({ plan: PLAN, lots: [{ id: 'lot_a', rect: [-6, -32.5, 6, -7.5] }], seed: 3 })
const inlets = surfacePiecesOf(generated.networks).filter((piece) => piece.kind === 'inlet_grate').map((piece) => [piece.at[0], piece.at[2]] as const)
const STREET: StreetSpec = { id: 'main', frame: { x0: -60, x1: 60, axisZ: 0, halfRoad: 5, sidewalk: 2.5 }, inlets, driveways: [{ x0: 0, x1: 3.6, side: 0 }], downspouts: [{ at: [4, -6], area: 70 }], districtKind: 'residential_popular' }
const stub = { build: () => ({ group: new THREE.Group() }) }

describe('a minimal host with a street', () => {
  it('gets the underground, the rain and the parking with one call and nothing else wired', async () => {
    const world = await makeWorld({ bounds: [-70, -30, 70, 30], ground: { surface: 'lawn', zones: [{ rect: [-60, -8, 60, 8], surface: 'sidewalk' }, { rect: [-60, -5, 60, 5], surface: 'road' }] } })
    const pack = attachStreet(world, { THREE, generated, streets: [STREET], houses: { setLotWater: () => true, setLotGrid: () => true }, weather: () => ({ rain: 40, groundWetness: 0.8, sun: 0.5 }), seed: 1, vehicles: stub })
    // the parts are there, in the world's own frame
    expect(pack.sewers && pack.leaks).toBeTruthy()
    expect(pack.runoff).toHaveLength(1)
    expect(pack.parking[0]!.bays.length).toBeGreaterThan(4)
    expect(pack.parking[0]!.violations).toEqual([])
    expect(world.frame.systems().map((system) => system.id)).toEqual(expect.arrayContaining(['street.leaks', 'street.runoff']))
    // a blow that digs the road reaches the pipes, the world's fluids leak
    const pipe = pack.sewers!.buried.pipes.find((entry) => entry.kind === 'water_main')!
    const [x, z] = [(pipe.from[0] + pipe.to[0]) / 2, (pipe.from[2] + pipe.to[2]) / 2]
    world.ground.showBlow(world.ground.terrain.strike('explosive', { x, z, energy: 1e8 }))
    expect(pack.leaks!.running.length).toBeGreaterThan(0)
    // the rain runs: the weather's rain falls on the street each step of the frame
    pack.dispose()
  })

  it('turns each part off by an explicit false', async () => {
    const world = await makeWorld()
    const pack = attachStreet(world, { THREE, generated, streets: [STREET], houses: { setLotWater: () => true, setLotGrid: () => true }, seed: 1, vehicles: false, options: { underground: false, runoff: false, parking: false } })
    expect(pack.sewers).toBeUndefined()
    expect(pack.runoff).toEqual([])
    expect(pack.parking).toEqual([])
    pack.dispose()
  })
})
