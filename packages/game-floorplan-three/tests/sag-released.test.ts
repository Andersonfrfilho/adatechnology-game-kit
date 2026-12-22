import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { physicsOption } from './setup-physics'

const STEP = 1 / 60
/** How far (m) under the floor the lowest drawn vertex of a loose piece may go, as in the nightly soak. */
const SUNK = 0.05

const isDrawn = (node: THREE.Object3D): boolean => node.visible && (!node.parent || isDrawn(node.parent))

/** The lowest drawn vertex (m) of any loose piece of `type`, broken part by part from the floor up and left to lie. */
function lowestAfterBreaking(type: string): number {
  const made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, options: { chairs: false } })
  const scene = new THREE.Scene()
  const world = createDestruction()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const id = world.add(made.spec, { id: type })
  const root = made.build(THREE)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind(id, root)
  if (!made.fixed) renderer.makePiece(id)
  const step = (seconds: number): void => {
    for (let t = 0; t < seconds; t += STEP) {
      world.update(STEP)
      renderer.update(STEP)
    }
  }
  step(1)
  for (const part of [...made.spec.parts].sort((a, b) => (a.position?.[1] ?? 0) - (b.position?.[1] ?? 0))) {
    for (let i = 0; i < 12; i++) {
      const state = world.part(id, part.id)
      if (!state || state.status === 'broken' || state.status === 'ashes' || state.status === 'melted') break
      world.hitPart(id, part.id, { type: 'blunt', point: part.position ?? [0, 0, 0], direction: [0, 0, -1], energy: 20000, radius: 0.05, source: 'test' })
    }
    step(0.3)
  }
  step(3)
  const drawn = new THREE.Box3()
  for (const piece of renderer.pieces()) {
    piece.root.traverse((node) => {
      if (node instanceof THREE.Mesh && isDrawn(node)) drawn.expandByObject(node, true)
    })
  }
  return drawn.isEmpty() ? 0 : drawn.min.y
}

describe('a sag goes with the frame it was of', () => {
  it.each(['tv_unit', 'tv_unit_large', 'sideboard', 'pantry', 'pergola'])('%s broken to the end draws nothing loose under the floor', (type) => {
    expect(lowestAfterBreaking(type)).toBeGreaterThan(-SUNK)
  })
})
