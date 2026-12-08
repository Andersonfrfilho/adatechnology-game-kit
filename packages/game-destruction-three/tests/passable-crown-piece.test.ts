import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

// A crown of leaves that broke off a tree with a fruit hanging under it (property-break, fruit_tree, 2026-12-07): bodies go through the leaves, the ground does not. The
// leaves say what holds them (`userData.solids`: the cores of their clumps); when the fruit comes off, the piece is still held by those, never by the box round the leaves.

const STEP = 1 / 60
const CROWN_RADIUS = 1.5
const CORE: readonly [number, number, number] = [0.7, 0.5, 0.7]
const FRUIT = 0.12

const crownWithFruit = (): { renderer: ReturnType<typeof createDestructionRenderer>; world: FakeWorld; centreY: () => number } => {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
  world.addObject('crown', [partState('leaves', 'wood', { mass: 300 }), partState('fruit', 'wood', { mass: 1 })])
  const leaves = new THREE.Mesh(new THREE.SphereGeometry(CROWN_RADIUS, 16, 12))
  leaves.userData.destructionPassable = true
  leaves.userData.solids = [{ center: [0, 0, 0], half: [...CORE], rotation: [0, 0, 0, 1], kind: 'cylinder' }]
  const fruit = new THREE.Mesh(new THREE.BoxGeometry(FRUIT, FRUIT, FRUIT))
  fruit.position.set(0.3, -CORE[1] - FRUIT / 2, 0)
  const root = new THREE.Group()
  root.add(leaves, fruit)
  root.position.set(0, CROWN_RADIUS + 0.5, 0)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('crown', root, { parts: { leaves, fruit } })
  renderer.makePiece('crown')
  const centreY = (): number => {
    root.updateMatrixWorld(true)
    return leaves.getWorldPosition(new THREE.Vector3()).y
  }
  return { renderer, world, centreY }
}

describe('a loose crown of leaves is held by the ground', () => {
  it('lies on the cores of its clumps, before and after the fruit under it breaks off', () => {
    const { renderer, world, centreY } = crownWithFruit()
    for (let t = 0; t < 3; t += STEP) renderer.update(STEP)
    // resting on its cores (half 0.5 m up): the leaves sink, the crown does not lie on the fruit
    expect(centreY()).toBeGreaterThan(CORE[1] - 0.05)
    const fruit = world.part('crown', 'fruit')
    if (fruit) fruit.status = 'broken'
    world.emit({ type: 'fracture', object: 'crown', part: 'fruit', point: [0.3, 0.1, 0], style: 'splinter', fragments: [] })
    const before = centreY()
    let lowest = Infinity
    let highest = -Infinity
    for (let t = 0; t < 3; t += STEP) {
      renderer.update(STEP)
      lowest = Math.min(lowest, centreY())
      highest = Math.max(highest, centreY())
    }
    expect(lowest, 'the crown never goes under the ground').toBeGreaterThan(CORE[1] - 0.05)
    // nothing pushed it: losing the fruit under it lets it down onto its core, it never lifts it (the box round the leaves under the ground threw it up 1 m)
    expect(highest - before, 'the crown never rises').toBeLessThan(0.02)
    expect(centreY()).toBeLessThan(CORE[1] + 0.1)
  })

  // a crown of a fruit tree lying on its cores with its fruit hanging in the leaves, 1.4 m up (d-floating-after-break, fruit_tree, 2026-12-08): what the piece lies on is
  // what it stands as, so the ground under the core holds it, and the fruit over it is not left in the air
  it('stands as the cores it lies on: its shown boxes reach the ground under it', () => {
    const { renderer } = crownWithFruit()
    for (let t = 0; t < 3; t += STEP) renderer.update(STEP)
    const leaves = renderer.shownBoxes('crown', 'leaves')
    expect(leaves.length, 'the leaves stand as their core').toBeGreaterThan(0)
    expect(Math.min(...leaves.map((box) => box[1])), 'the bottom of the core, on the ground').toBeLessThan(0.05)
    // the core (turned any way about the up axis as it settled), never the sphere of leaves round it
    const across = Math.max(...leaves.map((box) => box[3])) - Math.min(...leaves.map((box) => box[0]))
    expect(across).toBeLessThan(2 * Math.hypot(CORE[0], CORE[2]) + 0.02)
  })
})
