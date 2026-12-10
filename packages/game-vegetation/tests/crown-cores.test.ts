// A crown of leaves is passable (bodies go through it), so a crown that comes loose with a fruit or a twig under it was held only by those: a 100 kg crown swung on
// a fruit stalk, its leaves down through the ground, and never came to rest (tree_small in broken-catalogue-settles, CLAUDE.md §12). Each shell of leaves (`clump`) now
// gives the piece it is drawn for a core, and the mesh lists the cores as its solids (`userData.solids`, what game-destruction-three holds a passable mesh by).
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { generate, type CrownStyle, type PlantMesh, type PlantPiece } from '../src'
import { createPlantObject } from '../src/three'

// willow is left out of "every crown": its strips are curtains with no shell, and a crown of strips alone has no core
const STYLES: readonly (CrownStyle | undefined)[] = [undefined, 'dome', 'cloud', 'umbrella', 'lumpy', 'sphere', 'sparse_high']
const SEEDS = 6

const treeOf = (crownStyle: CrownStyle | undefined, seed: number, scale = 1): PlantMesh =>
  generate({ archetype: 'broadleaf_tree', height: 9, crownRadius: 3.5, ...(crownStyle ? { crownStyle } : {}) }, { seed, scale })

/** The leaves of every crown: the crown piece itself, or `<crown>:foliage` when its twig was drawn first (sparse_high). */
const crownsOf = (plant: PlantMesh): PlantPiece[] => plant.pieces.filter((piece) => piece.kind === 'crown' && piece.part === 'foliage')

describe('the crown of a broadleaf tree lies on the cores of its masses of leaves', () => {
  it.each(STYLES.map((style) => [style ?? 'unstyled', style] as const))('%s: every crown has cores, each inside its leaves', (_, style) => {
    const wrong: string[] = []
    for (let seed = 1; seed <= SEEDS; seed++) {
      for (const crown of crownsOf(treeOf(style, seed))) {
        if (!crown.cores?.length) {
          wrong.push(`seed ${seed}: ${crown.id} has no core`)
          continue
        }
        for (const core of crown.cores) {
          const out = [0, 1, 2].some((k) => core.center[k]! - core.half[k]! < crown.bounds.min[k]! || core.center[k]! + core.half[k]! > crown.bounds.max[k]!)
          if (out || core.half.some((half) => !(half > 0))) wrong.push(`seed ${seed}: ${crown.id} core ${core.center.map((v) => v.toFixed(2))} ± ${core.half.map((v) => v.toFixed(2))}`)
        }
      }
    }
    expect(wrong).toEqual([])
  })

  it('scales the cores with the plant', () => {
    const [small, big] = [treeOf('lumpy', 3), treeOf('lumpy', 3, 2)]
    const core = crownsOf(small)[0]?.cores?.[0]
    const twice = crownsOf(big)[0]?.cores?.[0]
    expect(core).toBeDefined()
    for (let k = 0; k < 3; k++) {
      expect(twice?.center[k]).toBeCloseTo((core?.center[k] ?? NaN) * 2, 6)
      expect(twice?.half[k]).toBeCloseTo((core?.half[k] ?? NaN) * 2, 6)
    }
  })

  it('gives no core to wood or fruit', () => {
    for (const style of STYLES) for (const piece of treeOf(style, 1).pieces) if (piece.part !== 'foliage') expect(piece.cores, `${style}/${piece.id}`).toBeUndefined()
  })

  it('lists the cores as the solids of the crown mesh, in the mesh space', () => {
    const plant = treeOf(undefined, 2)
    const object = createPlantObject(THREE, plant, undefined, { separable: true })
    for (const crown of crownsOf(plant)) {
      const mesh = object.getObjectByName(crown.id) as THREE.Mesh
      expect(mesh.userData.destructionPassable, crown.id).toBe(true)
      const solids = mesh.userData.solids as { center: number[]; half: number[]; rotation: number[]; kind: string }[]
      expect(solids, crown.id).toHaveLength(crown.cores?.length ?? -1)
      solids.forEach((solid, i) => {
        const core = crown.cores?.[i]
        expect(solid.kind).toBe('box')
        expect(solid.rotation).toEqual([0, 0, 0, 1])
        expect(solid.half).toEqual(core?.half)
        for (let k = 0; k < 3; k++) expect(solid.center[k]! + mesh.position.getComponent(k)).toBeCloseTo(core?.center[k] ?? NaN, 6)
      })
    }
  })
})
