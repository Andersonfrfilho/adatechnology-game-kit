import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createVfx } from '@adatechnology/game-vfx'

import { createDestructionRenderer } from '../src/renderer'
import type { FireStyle } from '../src/types'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

/** A renderer over a fake world with its effects world spied: what lights a fire (`fire`) and what lets off sprites (`burst`). */
function setup(fireStyle?: FireStyle) {
  const vfx = createVfx()
  const fire = vi.spyOn(vfx, 'fire')
  const stop = vi.spyOn(vfx, 'stop')
  const burst = vi.spyOn(vfx, 'burst')
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene: new THREE.Scene(), world: world.asWorld(), vfx, eventBudgetMs: Infinity, ...(fireStyle ? { fireStyle } : {}) })
  const flames = () => burst.mock.calls.filter(([kind]) => kind === 'fire').length
  return { renderer, world, fire, stop, flames }
}

/** Binds a burning wooden seat to the renderer. */
function burningSeat(renderer: ReturnType<typeof setup>['renderer'], world: FakeWorld): void {
  const st = world.addObject('o1', [partState('seat', 'wood_soft')])
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5))
  const root = new THREE.Group()
  root.add(mesh)
  root.updateMatrixWorld(true)
  renderer.bind('o1', root, { parts: { seat: mesh } })
  st.parts[0]!.burning = true
  world.emit({ type: 'ignite', object: 'o1', part: 'seat', point: [0, 0, 0] })
  for (let frame = 0; frame < 5; frame++) renderer.update(1 / 60)
}

describe('the style of fire and smoke (RendererOptions.fireStyle)', () => {
  it('by default a place kept on fire is one volumetric fire for as long as it is fed, never flame sprites', () => {
    const { renderer, fire, stop, flames } = setup()
    for (let frame = 0; frame < 60; frame++) {
      renderer.burnAt('stain#1', [1, 0, 2], 0.4, 2)
      renderer.update(1 / 60)
    }
    expect(fire).toHaveBeenCalledTimes(1)
    expect(fire.mock.calls[0]![0]).toMatchObject({ point: [1, 0, 2], radius: 0.4 })
    expect(flames()).toBe(0)
    expect(stop).not.toHaveBeenCalled()
    // no longer fed: it burns out once its seconds pass
    for (let frame = 0; frame < 150; frame++) renderer.update(1 / 60)
    expect(stop).toHaveBeenCalledTimes(1)
  })

  it('a place that moves lights again where it is now; stopBurn and clear put it out', () => {
    const { renderer, fire, stop } = setup('volumetric')
    renderer.burnAt('zone#1', [0, 0, 0], 0.5, 5)
    renderer.burnAt('zone#1', [0.1, 0, 0], 0.5, 5)
    expect(fire).toHaveBeenCalledTimes(1)
    renderer.burnAt('zone#1', [3, 0, 0], 0.5, 5)
    expect(fire).toHaveBeenCalledTimes(2)
    renderer.burnAt('zone#2', [5, 0, 0], 1, 5)
    renderer.stopBurn('zone#1')
    expect(stop).toHaveBeenCalledTimes(2)
    renderer.clear()
    expect(stop).toHaveBeenCalledTimes(3)
  })

  it('the particles style lets off flame sprites at each call and lights no volumetric fire, for places and for parts', () => {
    const { renderer, world, fire, flames } = setup('particles')
    for (let frame = 0; frame < 10; frame++) renderer.burnAt('stain#1', [1, 0, 2], 0.4, 2)
    expect(flames()).toBe(10)
    burningSeat(renderer, world)
    expect(fire).not.toHaveBeenCalled()
    expect(flames()).toBeGreaterThan(10)
  })

  it('a burning part is the volumetric fire by default', () => {
    const { renderer, world, fire } = setup()
    burningSeat(renderer, world)
    expect(fire).toHaveBeenCalledTimes(1)
  })
})
