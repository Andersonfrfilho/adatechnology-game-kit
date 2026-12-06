// A leaf drawn in several parts (a drawer of the plan furniture: its front, its pull and the box behind; the sauna's door: its board, its pane and its handle) opens
// whole: the hand takes it by the front and every part its clip moves goes along. Before, each part was a leaf of its own and the hand moved only the one the eye was
// on, so the vanity table's drawers "did not open" (a board inside slid out alone, the front stayed).
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { AnimationClipSpec, TestableModule } from '@adatechnology/game-contracts'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import type { ScenarioContext } from '../src'
import { makeRoom } from './helpers'

const TRAVEL = 0.3
const DRAWER = ['front', 'pull', 'box'] as const
const open: AnimationClipSpec = {
  id: 'open_drawer_0',
  duration: 0.6,
  keys: [
    { t: 0, parts: Object.fromEntries(DRAWER.map((id) => [id, { position: [0, 0, 0], rotation: [0, 0, 0] }])) },
    { t: 0.6, parts: Object.fromEntries(DRAWER.map((id) => [id, { position: [0, 0, TRAVEL], rotation: [0, 0, 0] }])) },
  ],
}
const box = (id: string, size: [number, number, number], position: [number, number, number]) => ({ id, material: 'mdf', mass: 2, shape: { kind: 'box' as const, size }, position })
const parts = [box('body', [0.8, 0.05, 0.5], [0, 0.025, 0]), box('front', [0.6, 0.2, 0.02], [0, 0.7, 0.24]), box('pull', [0.1, 0.02, 0.02], [0, 0.7, 0.26]), box('box', [0.56, 0.15, 0.4], [0, 0.68, 0.02])]
const spec: DestructibleSpec = { name: 'chest', parts, joints: DRAWER.map((id) => ({ id: `slide_${id}`, a: 'body', b: id, kind: 'hinge' as const })) }
const chest: TestableModule<ScenarioContext> = {
  id: 'chests',
  name: 'Chests',
  group: 'Chests',
  items: () => [
    {
      id: 'chest',
      name: 'Chest',
      build: (T) => {
        const three = T as typeof THREE
        const g = new three.Group()
        for (const p of parts) {
          const mesh = new three.Mesh(new three.BoxGeometry(...(p.shape.size as [number, number, number])), new three.MeshStandardMaterial())
          mesh.name = p.id
          mesh.position.set(...(p.position as [number, number, number]))
          g.add(mesh)
        }
        return g
      },
      spec,
      movable: false,
      animations: [open],
    },
  ],
  scenarios: () => [],
}

describe('a leaf drawn in several parts', () => {
  it('is one leaf, taken by its front, and opening it moves every part of its clip', () => {
    const room = makeRoom({ scenery: { table: null, shelf: null } })
    room.loadModule(chest)
    const so = room.spawn('chest', [0, 0, -3], 0)
    expect(room.leaves(so.objectId)).toEqual(['front'])
    const before = DRAWER.map((id) => so.root.getObjectByName(id)!.position.z)
    // the eye on the box behind the front still opens the drawer
    expect(room.useLeaf(so.objectId, 'box')).toBe(true)
    for (let i = 0; i < 4 * 60; i++) room.update(1 / 60)
    DRAWER.forEach((id, at) => expect(so.root.getObjectByName(id)!.position.z - before[at]!, id).toBeCloseTo(TRAVEL, 3))
    expect(room.leafOpening(so.objectId, 'pull')).toBe(1)
  })
})
