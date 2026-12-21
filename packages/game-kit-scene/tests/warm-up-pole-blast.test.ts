// @vitest-environment happy-dom
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { DEFAULT_MODULAR_SUPPORTS, createUrban } from '@adatechnology/game-urban'
import type { CityPlanInput } from '@adatechnology/game-urban'
import { createUrbanThree } from '@adatechnology/game-urban-three'

import { createFakeWebGl } from '../../../test-support/fake-webgl'
import { attachPowerNetworks, composeNeighborhood } from '../src'
import { makeWorld } from './world-helpers'

/**
 * The first rocket at a street pole stalled the frame (~394 ms of shader links in the profile): the blast linked programs the load-time warm-up had not. three r160's own
 * WebGLRenderer on a context that draws nothing counts them (`linked`), as in a browser. The camera looks at the pole, away from the point where the warm-up plays each
 * explosion: a mesh the camera does not see (a shock's shell and ring) is culled and links its program only when it is drawn.
 */
const modularPoles = new Map(DEFAULT_MODULAR_SUPPORTS.map((spec) => [spec.id, spec]))
const town = (lines: CityPlanInput['lines']): CityPlanInput => ({ id: 'scenario', scale: 'town', size: [300, 300], districts: [{ id: 'centre', kind: 'commercial_center', rect: [-150, -150, 150, 150] }], lines })
const eastStreet = { id: 'east', kind: 'street', width: 10, points: [[0, 0], [90, 0]] } as const
const eastLots = [{ id: 'lot_1', rect: [22, -25, 34, -7] }, { id: 'lot_2', rect: [62, -25, 74, -7] }] as const
const FRAMES = 120

describe('the first blast at a street pole links no program', () => {
  it('draws the rocket at the pole with every program already linked by the warm-up', async () => {
    const generated = composeNeighborhood({ plan: town([eastStreet]), lots: eastLots, seed: 9 })
    const pole = generated.networks.nodes.find((node) => node.id === 'pole:east:03')!
    const fake = createFakeWebGl()
    const gl = new THREE.WebGLRenderer({ canvas: fake.canvas, context: fake.context })
    gl.shadowMap.enabled = true
    const world = await makeWorld({ renderer: gl, bounds: [-100, -30, 100, 30], ground: { surface: 'lawn', zones: [{ rect: [-100, -8, 100, 8], surface: 'sidewalk' }, { rect: [-100, -5, 100, 5], surface: 'road' }] } })
    const drawn = createUrbanThree(THREE, { lights: world.lights }).drawNetworks(generated.networks, { isNight: true, modularPoles: createUrban().modularPoles })
    world.view.scene.add(drawn.root)
    const houses = { setLotWater: () => true, setLotGrid: () => true }
    const pack = attachPowerNetworks(world, { THREE, generated, drawn, modularPoles, houses, lamps: drawn })
    const camera = world.view.camera
    camera.position.set(pole.at[0] - 6, 2, pole.at[2] + 6)
    camera.lookAt(pole.at[0], 3, pole.at[2])
    camera.updateMatrixWorld(true)
    world.warmUp()
    const linked = fake.linked()
    const at: [number, number, number] = [pole.at[0], 0.5, pole.at[2]]
    world.destruction.world.explode(at, 2e7, 6)
    world.effects.world.explosion('pg7v', at, { seed: 1 })
    pack.blast({ point: at, energy: 2e7, radius: 6 })
    for (let frame = 0; frame < FRAMES; frame++) {
      world.frame.scheduler.frame(1 / 60, { render: false, exact: true })
      gl.render(world.view.scene, camera)
    }
    // the blast did break the pole (rebar bared, pieces and fragments in flight) and the frames drew it
    expect(world.destruction.renderer.stats().pieces).toBeGreaterThan(0)
    expect(world.destruction.renderer.rebarCount()).toBeGreaterThan(0)
    expect(gl.info.render.frame).toBeGreaterThan(FRAMES)
    expect(fake.linked()).toBe(linked)
    pack.dispose()
  })
})
