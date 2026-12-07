import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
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
function crownBroken(type: string, seed: number): { floating: string[]; hanging: string[]; crown: number } {
  // as the furniture room lays it (`furnitureItems`): a species of the vegetation SDK, picked by the seed
  const made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog, document: fakeDocument, seed })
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
  const crown = made.spec.parts.filter((part) => part.tags?.includes('leaf'))
  for (const part of crown) {
    const at: [number, number, number] = [part.position?.[0] ?? 0, part.position?.[1] ?? 0, part.position?.[2] ?? 0]
    for (let i = 0; i < 12; i++) {
      const state = world.part(id, part.id)
      if (!state || state.status === 'broken' || state.status === 'ashes' || state.status === 'melted') break
      world.hitPart(id, part.id, { type: 'blunt', point: at, direction: [0, 0, -1], energy: 20000, radius: 0.05, source: 'test' })
    }
  }
  run(6)
  // the fruit that hung among the leaves: still a part of the standing tree with no stalk left to hang on (a fruit hangs by its stalk, `<fruit>_wood`)
  const fruit = made.spec.parts.filter((part) => part.tags?.includes('fruit'))
  const standing = (partId: string): boolean => {
    const state = world.part(id, partId)
    return state !== null && state !== undefined && (state.status === 'intact' || state.status === 'damaged')
  }
  // what a fruit is held by: the parts it is jointed to (its stalk, the twig or the trunk it grows on), and what those are jointed to in turn but the crown
  const partners = (partId: string): string[] => (made.spec.joints ?? []).flatMap((joint) => (joint.a === partId ? [joint.b] : joint.b === partId ? [joint.a] : []))
  const crownIds = new Set(crown.map((part) => part.id))
  const heldByWood = (partId: string): boolean => partners(partId).some((other) => !crownIds.has(other) && standing(other) && (other === `${partId}_wood` ? partners(other).some((next) => next !== partId && !crownIds.has(next) && standing(next)) : true))
  const hanging = fruit.filter((part) => standing(part.id) && (part.position?.[1] ?? 0) > 0.3 && !heldByWood(part.id))
  return { floating: floatingObjects(world, renderer, scene), hanging: hanging.map((part) => part.id), crown: crown.length }
}

describe('a tree whose crown is blown away drops the fruit that hung on it (CLAUDE.md §12: nothing broken is left in the air)', () => {
  // every species the house plants for a fruit tree (mango, avocado, lemon, jabuticaba: one per seed)
  for (const seed of [0, 1, 2, 3]) {
    it(`fruit_tree #${seed}: no fruit is left in the air once the whole crown is gone, and nothing of it floats`, () => {
      const { floating, hanging, crown } = crownBroken('fruit_tree', seed)
      expect(crown).toBeGreaterThan(0)
      expect(hanging).toEqual([])
      expect(floating).toEqual([])
    })
  }
})
