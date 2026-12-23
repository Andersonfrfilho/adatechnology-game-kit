// @vitest-environment happy-dom
import '../../../test-support/canvas-2d'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { generateNetworks } from '@adatechnology/game-urban/networks'
import type { CityPlanInput } from '@adatechnology/game-urban'

import { attachStreet } from '../src'
import type { StreetSpec } from '../src'
import { makeWorld } from './world-helpers'

/**
 * One blast touches every vehicle parked on a street, and a touched vehicle draws its own model, hundreds of parts. Counted here with no GPU: what the camera's pass would draw of the street
 * once the blast is over. Drawn part by part, 35 touched vehicles were 9,900 of the 12,200 draw calls of the battle's retreat.
 */

const PLAN: CityPlanInput = {
  id: 'minimal_host',
  scale: 'town',
  size: [300, 300],
  districts: [{ id: 'periphery', kind: 'residential_popular', rect: [-150, -150, 150, 150] }],
  lines: [{ id: 'main_street', kind: 'street', width: 10, points: [[-60, 0], [60, 0]] }],
}
const generated = generateNetworks({ plan: PLAN, lots: [], seed: 3 })
const STREET: StreetSpec = { id: 'main', frame: { x0: -30, x1: 30, axisZ: 0, halfRoad: 5, sidewalk: 2.5 }, inlets: [] }
const DT = 1 / 30

const drawnMeshes = (root: THREE.Object3D): THREE.Mesh[] => {
  const found: THREE.Mesh[] = []
  root.traverseVisible((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && mesh.layers.isEnabled(0) && mesh.geometry.drawRange.count !== 0) found.push(mesh)
  })
  return found
}

afterEach(() => vi.restoreAllMocks())

describe('the vehicles a blast touched', () => {
  it('draw a few calls each once it is over, near or far', async () => {
    let ms = 0
    vi.spyOn(performance, 'now').mockImplementation(() => ms)
    const world = await makeWorld({ bounds: [-40, -20, 40, 20] })
    const pack = attachStreet(world, { THREE, generated, streets: [STREET], houses: { setLotWater: () => true, setLotGrid: () => true }, seed: 1, options: { underground: false, runoff: false, trees: false } })
    const cars = world.destruction.world.ids().filter((id) => id.startsWith('parked:'))
    expect(cars.length).toBeGreaterThan(4)
    /** A frame of the world, its simulation and its draw (each mesh drawn once tells it is on the GPU). */
    const frame = (): void => {
      ms += DT * 1000
      world.frame.scheduler.advance(DT, { dt: DT })
      for (const mesh of drawnMeshes(world.view.scene)) mesh.onAfterRender(undefined as never, undefined as never, undefined as never, mesh.geometry, mesh.material as THREE.Material, undefined as never)
    }
    const touched = (): THREE.Object3D[] => world.view.scene.children.filter((child) => child.userData.vehicle !== undefined)
    world.view.camera.position.set(0, 2, 0)
    world.destruction.world.explode([0, 1, 0], 2e6, 30, 'test')
    frame()
    expect(touched().length, 'the blast touched the vehicles near it').toBeGreaterThan(3)
    for (let k = 0; k < 120; k++) frame()
    const draws = (): number => touched().reduce((sum, root) => sum + drawnMeshes(root).length, 0) / touched().length
    const near = draws()
    world.view.camera.position.set(0, 2, 200)
    for (let k = 0; k < 60; k++) frame()
    const far = draws()
    expect(near, 'near: batched by material').toBeLessThan(80)
    expect(far, 'far: fused').toBeLessThan(25)
    // the paint of the bays: one draw
    expect(drawnMeshes(pack.parking[0]!.drawn.root).length).toBeLessThan(3)
    pack.dispose()
    expect(touched()).toEqual([])
    expect(world.frame.systems().filter((system) => system.id === 'scene.vehicle-lod')).toEqual([])
  }, 120_000)
})
