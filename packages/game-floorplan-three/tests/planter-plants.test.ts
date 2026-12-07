import { kitOriginOf } from '@adatechnology/game-contracts'
import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { planterPlants } from '../src/furniture/planter-box'
import { houseVegetationMaps } from '../src/vegetation/house-species'
import { fakeDocument } from './helpers/fake-document'

const PLANTERS = Object.entries(houseVegetationMaps().VEG_PLANTER)

/** A planter laid alone (the room) carries the plants the house puts in it: the same scatter, every plant a species of the vegetation SDK, every part drawn. */
describe('a planter laid alone carries its plants', () => {
  it.each(PLANTERS)('%s', (type, species) => {
    const made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, seed: 3 })
    const placements = planterPlants({ species, w: made.size.w, d: made.size.d, seed: `furniture_${type}_3` })
    expect(placements.length).toBeGreaterThan(0)
    const root = made.build(THREE)
    const plants = root.children.filter((child) => kitOriginOf(child)?.owner === 'game-vegetation')
    expect(plants.map((plant) => plant.userData.species)).toEqual(placements.map((placement) => placement.species))
    // every part of the spec is drawn by a mesh of its name, the plants' included
    const drawn = new Set<string>()
    root.traverse((node) => {
      if (typeof node.userData.destructionPart === 'string') drawn.add(node.userData.destructionPart)
    })
    expect(made.spec.parts.map((part) => part.id).filter((id) => !drawn.has(id))).toEqual([])
  })
})
