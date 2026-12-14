import { kitOriginOf } from '@adatechnology/game-contracts'
import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { planterPlants } from '../src/furniture/planter-box'
import { houseVegetationMaps } from '../src/vegetation/house-species'
import { fakeDocument } from './helpers/fake-document'
import { houseOf, planOf } from './helpers/houses'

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

interface Footprint {
  readonly x: number
  readonly z: number
  readonly ry: number
  readonly w: number
  readonly d: number
}

/** How far (m) a vertex of the drawn plants stands outside the nearest of the footprints (0 when every one is over one). */
function overhang(plants: readonly THREE.Object3D[], footprints: readonly Footprint[]): number {
  const point = new THREE.Vector3()
  let worst = 0
  let vertices = 0
  for (const plant of plants) {
    plant.updateWorldMatrix(true, true)
    plant.traverse((node) => {
      const position = (node as THREE.Mesh).isMesh ? (node as THREE.Mesh).geometry.getAttribute('position') : undefined
      for (let i = 0; position && i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld)
        vertices++
        const outside = footprints.map((box) => {
          const dx = point.x - box.x, dz = point.z - box.z, c = Math.cos(box.ry), s = Math.sin(box.ry)
          return Math.max(Math.abs(dx * c - dz * s) - box.w / 2, Math.abs(dx * s + dz * c) - box.d / 2, 0)
        })
        worst = Math.max(worst, Math.min(...outside))
      }
    })
  }
  expect(vertices).toBeGreaterThan(0)
  return worst
}

const SEEDS = [1, 2, 3, 4, 5]

/** A planter stands against the lot's wall: a plant that leaves its footprint goes through it (R8). */
describe('no plant of a planter leaves its footprint', () => {
  it.each(PLANTERS)('%s laid alone', (type) => {
    for (const seed of SEEDS) {
      const made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, seed })
      const plants = made.build(THREE).children.filter((child) => kitOriginOf(child)?.owner === 'game-vegetation')
      expect(overhang(plants, [{ x: 0, z: 0, ry: 0, w: made.size.w, d: made.size.d }]), `seed ${seed}`).toBe(0)
    }
  })

  it.each(['high', 'game'] as const)('every planter of a house, turned ones too (%s quality)', (quality) => {
    let checked = 0
    for (const seed of SEEDS) {
      const plan = planOf('single_storey_a', seed)
      // the library lays a planter with a chance: not every seed has one
      const planters = plan.items.filter((item) => item.type in houseVegetationMaps().VEG_PLANTER)
      if (planters.length === 0) continue
      checked++
      const turned = planters.map((item) => ({ ...item, ry: (item.ry ?? 0) + 0.6 }))
      for (const items of [planters, turned]) {
        const { house } = houseOf({ ...plan, items }, {}, { quality })
        const plants: THREE.Object3D[] = []
        house.group.traverse((node) => {
          if (node.name === 'vegetation') plants.push(node)
        })
        const footprints = items.map((item) => ({ x: item.x, z: item.z, ry: item.ry ?? 0, w: item.w, d: item.d }))
        expect(overhang(plants, footprints), `seed ${seed}`).toBe(0)
      }
    }
    expect(checked).toBeGreaterThan(1)
  })
})
