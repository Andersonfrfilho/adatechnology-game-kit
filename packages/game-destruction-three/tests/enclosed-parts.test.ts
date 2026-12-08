import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const SIDE = 0.1
const AROUND: ReadonlyArray<readonly [string, number, number, number]> = [
  ['left', -1, 0, 0],
  ['right', 1, 0, 0],
  ['below', 0, -1, 0],
  ['above', 0, 1, 0],
  ['back', 0, 0, -1],
  ['front', 0, 0, 1],
]

/** A brick with one brick against each of its faces, drawn hidden (`userData.revealedBy`) as the household assembly draws an enclosed brick. */
function enclosedBrick(): { world: FakeWorld; renderer: ReturnType<typeof createDestructionRenderer>; inner: THREE.Mesh } {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), autoSplit: false })
  const ids = ['inner', ...AROUND.map(([id]) => id)]
  world.addObject('pier', ids.map((id) => partState(id, 'brick')))
  const root = new THREE.Group()
  const parts: Record<string, THREE.Mesh> = {}
  const brick = (id: string, x: number, y: number, z: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(SIDE, SIDE, SIDE))
    mesh.position.set(x * (SIDE + 0.006), 1 + y * (SIDE + 0.006), z * (SIDE + 0.006))
    root.add(mesh)
    parts[id] = mesh
    return mesh
  }
  const inner = brick('inner', 0, 0, 0)
  inner.visible = false
  inner.userData.revealedBy = AROUND.map(([id]) => id)
  for (const [id, x, y, z] of AROUND) brick(id, x, y, z)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('pier', root, { parts })
  return { world, renderer, inner }
}

describe('a brick enclosed by others is drawn once the masonry round it opens', () => {
  it('stays hidden while every brick round it stands, whatever happens to them that opens nothing', () => {
    const { world, renderer, inner } = enclosedBrick()
    world.emit({ type: 'damage', object: 'pier', part: 'above', amount: 5, hp: 95, damageType: 'blunt' })
    world.emit({ type: 'ignite', object: 'pier', part: 'left', point: [0, 1, 0] })
    renderer.update(1 / 60)
    expect(inner.visible).toBe(false)
    renderer.dispose()
  })

  it('shows when a brick round it breaks', () => {
    const { world, renderer, inner } = enclosedBrick()
    const state = world.state('pier')!
    state.parts.find((p) => p.id === 'front')!.status = 'broken'
    state.groups = [state.groups[0]!.filter((id) => id !== 'front')]
    world.emit({ type: 'destroyed', object: 'pier', part: 'front' })
    renderer.update(1 / 60)
    expect(inner.visible).toBe(true)
    renderer.dispose()
  })

  it('shows when a brick round it comes loose from the rest (another group)', () => {
    const { world, renderer, inner } = enclosedBrick()
    const state = world.state('pier')!
    state.groups = [state.groups[0]!.filter((id) => id !== 'above'), ['above']]
    world.emit({ type: 'detach', object: 'pier', joint: 'inner-above', parts: ['inner', 'above'], by: 'break', groups: state.groups })
    renderer.update(1 / 60)
    expect(inner.visible).toBe(true)
    renderer.dispose()
  })

  it('shows when a hole opens a brick round it', () => {
    const { world, renderer, inner } = enclosedBrick()
    world.emit({ type: 'hole', object: 'pier', part: 'right', hole: { position: [0, 0, 0], normal: [1, 0, 0], radius: 0.01, through: true }, worldPoint: [0.1, 1, 0] })
    renderer.update(1 / 60)
    expect(inner.visible).toBe(true)
    renderer.dispose()
  })
})
