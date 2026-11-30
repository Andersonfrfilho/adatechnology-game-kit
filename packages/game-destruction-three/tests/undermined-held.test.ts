import * as THREE from 'three'
import { markKitOrigin } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const STEP = 1 / 60

/**
 * A concrete pole of the furniture catalogue (the padrão de entrada) and a crater dug beside its foot, as the top of a pole cut by rounds digs when it lands next to the
 * stub: the ground under the foot's edge goes, and the stub is looked at as furniture that lost its floor (`checkUndermined`).
 */
function poleBesideCrater(fixed: boolean): string[] {
  const hole = { x: 0.35, z: 0, radius: 0.4 }
  let dug = false
  const groundAt = (x: number, z: number): number => (dug && Math.hypot(x - hole.x, z - hole.z) < hole.radius ? -0.5 : 0)
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), groundAt })
  world.addObject('pole', [partState('foot', 'concrete', { mass: 40 }), partState('shaft', 'concrete', { mass: 120 })])
  if (fixed) {
    world.fixed.add('pole')
    world.anchored.add('foot')
  }
  const root = new THREE.Group()
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.25, 0.3))
  foot.position.set(0, 0.125, 0)
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3, 0.26))
  shaft.position.set(0, 1.75, 0)
  root.add(foot, shaft)
  markKitOrigin(root, { owner: 'test', kind: 'furniture', id: 'pole' })
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('pole', root, { parts: { foot, shaft } })
  for (let t = 0; t < 0.5; t += STEP) renderer.update(STEP)
  dug = true
  renderer.wakeRegion(hole.x, hole.z, hole.radius)
  for (let t = 0; t < 2; t += STEP) renderer.update(STEP)
  return renderer.pieces().map((piece) => piece.objectId)
}

describe('what is set in the ground stands by its own load path when the ground beside it is dug', () => {
  it('a pole fixed where it was laid with its foot anchored is never let go as a piece by a crater beside its foot (the world says when its foot is lost)', () => {
    expect(poleBesideCrater(true)).toEqual([])
  })

  it('the same pole only standing on the floor loses it and goes over, as furniture does', () => {
    expect(poleBesideCrater(false)).toEqual(['pole'])
  })
})
