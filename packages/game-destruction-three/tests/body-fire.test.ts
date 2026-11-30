import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createVfx } from '@adatechnology/game-vfx'
import type { FireBody } from '@adatechnology/game-vfx'

import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const SHELVES = 5
const SHELF_GAP = 0.48

/** A bookcase of `SHELVES` shelves one over the other, each a part of the same object, all of them burning. */
function burningBookcase() {
  const vfx = createVfx()
  const fire = vi.spyOn(vfx, 'fire')
  const stop = vi.spyOn(vfx, 'stop')
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene: new THREE.Scene(), world: world.asWorld(), vfx, eventBudgetMs: Infinity })
  const ids = Array.from({ length: SHELVES }, (_, index) => `shelf${index}`)
  const st = world.addObject('bookcase', ids.map((id) => partState(id, 'wood_soft')))
  const root = new THREE.Group()
  const parts: Record<string, THREE.Mesh> = {}
  for (const [index, id] of ids.entries()) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.3))
    shelf.position.set(0, index * SHELF_GAP + 0.015, 0)
    root.add(shelf)
    parts[id] = shelf
  }
  root.updateMatrixWorld(true)
  renderer.bind('bookcase', root, { parts })
  for (const part of st.parts) part.burning = true
  for (const id of ids) world.emit({ type: 'ignite', object: 'bookcase', part: id, point: [0, 0, 0] })
  for (let frame = 0; frame < 30; frame++) renderer.update(1 / 60)
  return { renderer, world, st, fire, stop, vfx }
}

describe('the fire of a burning body (volumetric style)', () => {
  it('the burning shelves of one bookcase are one fire as tall as the bookcase, not a stack of a fire per shelf', () => {
    const { fire } = burningBookcase()
    expect(fire).toHaveBeenCalledTimes(1)
    const body = fire.mock.calls[0]![0].follow as FireBody
    expect(body.y).toBeCloseTo(0, 2)
    expect(body.height).toBeCloseTo((SHELVES - 1) * SHELF_GAP + 0.03, 2)
    expect(body.radius).toBeCloseTo(0.6, 2)
  })

  it('the effects world keeps that height: its flames leave the whole bookcase, not a layer at its foot', () => {
    const { vfx } = burningBookcase()
    vfx.update(1 / 60)
    const fires = vfx.fires()
    expect(fires).toHaveLength(1)
    expect(fires[0]!.h).toBeGreaterThan(1.5)
  })

  it('the fire stays while a shelf still burns and goes out when none does', () => {
    const { renderer, st, stop } = burningBookcase()
    for (const part of st.parts.slice(2)) part.burning = false
    for (let frame = 0; frame < 30; frame++) renderer.update(1 / 60)
    expect(stop).not.toHaveBeenCalled()
    for (const part of st.parts) part.burning = false
    for (let frame = 0; frame < 30; frame++) renderer.update(1 / 60)
    expect(stop).toHaveBeenCalledTimes(1)
  })
})
