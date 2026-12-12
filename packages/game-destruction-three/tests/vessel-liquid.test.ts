import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

/**
 * A vessel of any kind (a tank, a trough, a basin): a floor and two walls with the water drawn in the group of its floor, held by all three (`userData.destructionDrainParts`),
 * and a lid that holds none of it.
 */
function tank(groups: string[][] = [['floor', 'wall_l', 'wall_r', 'lid']]): { world: FakeWorld; renderer: ReturnType<typeof createDestructionRenderer>; water: THREE.Mesh } {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
  const ids = ['floor', 'wall_l', 'wall_r', 'lid']
  world.addObject('tank', ids.map((id) => partState(id, 'concrete')), groups)
  const root = new THREE.Group()
  const parts: Record<string, THREE.Mesh> = {}
  ids.forEach((id, i) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.4))
    mesh.position.set(i * 0.5, 0.5, 0)
    root.add(mesh)
    parts[id] = mesh
  })
  const water = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3))
  water.userData.material = 'water'
  water.userData.destructionDrainParts = ['floor', 'wall_l', 'wall_r']
  root.add(water)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('tank', root, { parts: { floor: [parts.floor!, water], wall_l: parts.wall_l!, wall_r: parts.wall_r!, lid: parts.lid! } })
  return { world, renderer, water }
}

const breakPart = (world: FakeWorld, id: string): void => {
  world.part('tank', id)!.status = 'broken'
  world.emit({ type: 'fracture', object: 'tank', part: id, point: [0, 0.5, 0], style: 'crumble', fragments: [] })
}

describe('the water a vessel holds is drawn with it and drains when the vessel is lost, whatever the vessel is', () => {
  it('stays while what holds none of it breaks', () => {
    const { world, renderer, water } = tank()
    breakPart(world, 'lid')
    renderer.update(1 / 60)
    expect(water.visible).toBe(true)
    renderer.dispose()
  })

  it.each(['floor', 'wall_l', 'wall_r'])('drains when %s, which holds it, breaks', (id) => {
    const { world, renderer, water } = tank()
    breakPart(world, id)
    renderer.update(1 / 60)
    expect(water.visible).toBe(false)
    renderer.dispose()
  })

  it('drains when a wall that holds it comes off the body the water lies in, and stays when the lid does', () => {
    for (const [off, stays] of [['wall_r', false], ['lid', true]] as const) {
      const { renderer, water } = tank([['floor', 'wall_l', 'wall_r', 'lid'].filter((id) => id !== off), [off]])
      renderer.update(1 / 60)
      expect(water.visible, off).toBe(stays)
      renderer.dispose()
    }
  })
})
