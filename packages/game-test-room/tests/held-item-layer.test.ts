import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { FIRST_PERSON_LAYER } from '@adatechnology/game-contracts'
import type { HostTakenItem, ModuleHost, Vec3 } from '@adatechnology/game-contracts'

import type { RoomAvatar } from '../src'
import { makeRoom } from './helpers'

const AT: Vec3 = [0, 1.0, -0.8]

/** A body with shoulders and hands: the room draws what a hand holds where the hand is. */
const bodyWithArms = (): RoomAvatar => {
  const root = new THREE.Group()
  const shoulders = { R: new THREE.Object3D(), L: new THREE.Object3D() }
  shoulders.R.position.set(0.2, 1.45, 0)
  shoulders.L.position.set(-0.2, 1.45, 0)
  root.add(shoulders.R, shoulders.L)
  return { root, update: () => undefined, hand: (side = 'R') => shoulders[side === 'L' ? 'L' : 'R'], shoulder: (side) => shoulders[side] }
}

/** A soda can, as a module hands it over. */
const can = (): HostTakenItem => ({
  itemId: 'soda_can',
  name: 'Refrigerante (lata)',
  position: AT,
  hands: 1,
  physical: { weightKg: 0.35, size: [0.066, 0.12, 0.066] },
  build: (T) => {
    const three = T as typeof THREE
    const root = new three.Group()
    root.add(new three.Mesh(new three.CylinderGeometry(0.033, 0.033, 0.12), new three.MeshStandardMaterial()))
    return root
  },
})

const held = (mode: 'first' | 'third'): { meshes: THREE.Mesh[] } => {
  const room = makeRoom()
  let lent: ModuleHost | null = null
  room.loadModule({ id: 'shelf', name: 'Shelf', group: 'Test', items: () => [], attach: (host) => {
      lent = host
      return () => undefined
    },
  })
  room.setAvatar(bodyWithArms())
  room.setCameraMode(mode)
  room.setTool('hand')
  room.look([0, 1.6, 0], AT)
  expect((lent as ModuleHost | null)?.takeInHand?.(can())).toBe(true)
  for (let frame = 0; frame < 90; frame++) room.update(1 / 60)
  expect(room.log.entries({ type: 'grab' })).toHaveLength(1)
  const taken = room.spawned().at(-1)
  const meshes: THREE.Mesh[] = []
  taken?.root.traverse((node) => void ((node as THREE.Mesh).isMesh && meshes.push(node as THREE.Mesh)))
  return { meshes }
}

describe('a thing held in the free right hand is drawn with the hands (first-person layer), so the hand never covers it', () => {
  it('first person: the can in the right hand is on the first-person layer, as the hand that holds it', () => {
    const { meshes } = held('first')
    expect(meshes.length).toBeGreaterThan(0)
    for (const mesh of meshes) expect(mesh.layers.mask).toBe(1 << FIRST_PERSON_LAYER)
  })

  it('third person: the body is drawn in the world, and the can with it', () => {
    const { meshes } = held('third')
    expect(meshes.length).toBeGreaterThan(0)
    for (const mesh of meshes) expect(mesh.layers.mask).toBe(1)
  })
})
