import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'

/** How far past the hinge line a box may start and still hold the lid there (m). */
const HINGE_REACH = 0.02

describe('a round lid turns about a hinge block drawn on its hinge line', () => {
  for (const type of ['hamper', 'water_tank']) {
    it(`the ${type}'s lid has a hinge: a box of the body that the hinge line goes through`, () => {
      const made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, options: { chairs: false } })
      const lid = made.openings.find((opening) => opening.kind === 'lid')
      expect(lid, 'the lid opening').toBeDefined()
      const [px, py, pz] = lid!.pivot
      const hinges = made.spec.parts.filter((part) => {
        if (lid!.parts.includes(part.id) || part.shape.kind !== 'box') return false
        const [x, y, z] = part.position
        const [sx, sy, sz] = part.shape.size
        return Math.abs(x - px) <= sx / 2 + HINGE_REACH && Math.abs(y - py) <= sy / 2 + HINGE_REACH && Math.abs(z - pz) <= sz / 2 + HINGE_REACH && sx > sz
      })
      expect(hinges.length).toBeGreaterThan(0)
    })
  }
})
