import { defaultFurnitureCatalog } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { floatingObjects } from './helpers/broken-checks'
import { fakeDocument } from './helpers/fake-document'
import { physicsOption } from './setup-physics'

const STEP = 1 / 60
const catalog = defaultFurnitureCatalog()

/** The tree laid in a world of its own, its crown (every foliage blob) broken, and what of it is left still and held by nothing some seconds later. */
function crownBroken(type: string): { floating: string[]; hanging: string[]; crown: number } {
  // as the furniture room lays it (`furnitureItems`): without the chairs a table draws around it
  const made = furnitureSpec(THREE, type, { catalog, document: fakeDocument, options: { chairs: false } })
  const scene = new THREE.Scene()
  const world = createDestruction()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const id = world.add(made.spec, { id: type })
  const root = made.build(THREE)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind(id, root)
  if (!made.fixed) renderer.makePiece(id)
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += STEP) {
      world.update(STEP)
      renderer.update(STEP)
    }
  }
  run(1)
  const crown = made.spec.parts.filter((part) => part.id.startsWith('plant_'))
  for (const part of crown) {
    const at: [number, number, number] = [part.position?.[0] ?? 0, part.position?.[1] ?? 0, part.position?.[2] ?? 0]
    for (let i = 0; i < 12; i++) {
      const state = world.part(id, part.id)
      if (!state || state.status === 'broken' || state.status === 'ashes' || state.status === 'melted') break
      world.hitPart(id, part.id, { type: 'blunt', point: at, direction: [0, 0, -1], energy: 20000, radius: 0.05, source: 'test' })
    }
  }
  run(6)
  // the fruit that hung on the crown: still a part of the standing tree, with no blob of the crown left to hang on
  const fruit = made.spec.parts.filter((part) => part.id.startsWith('plain_'))
  const hanging = fruit.filter((part) => {
    const state = world.part(id, part.id)
    // a fruit that came off is a piece of its own (no longer a part of the tree), or fell with its group
    return state !== null && state !== undefined && (state.status === 'intact' || state.status === 'damaged') && (part.position?.[1] ?? 0) > 0.3
  })
  return { floating: floatingObjects(world, renderer, scene), hanging: hanging.map((part) => part.id), crown: crown.length }
}

describe('a tree whose crown is blown away drops the fruit that hung on it (CLAUDE.md §12: nothing broken is left in the air)', () => {
  for (const type of ['fruit_tree']) {
    it(`${type}: no fruit is left in the tree once the whole crown is gone, and nothing of it floats`, () => {
      const { floating, hanging, crown } = crownBroken(type)
      // the crown is part of the tree in the room too: dropping a table's chairs (each in a frame of its own) dropped the blobs of the crown, drawn each in its own
      // turned frame, and the fruit hung on the branches 1 m under them, where no blast could take it off
      expect(crown).toBeGreaterThan(0)
      expect(hanging).toEqual([])
      expect(floating).toEqual([])
    })
  }
})
