import { describe, expect, it } from 'vitest'

import { TREE_RULES, TREE_VIOLATION, planTrees, validateTrees, violationsOf } from '../../src/networks'
import type { TreeSite, TreeSpecies } from '../../src/networks'

const TALL: TreeSpecies = { id: 'tall', height: 10, crownRadius: 3.5, trunkRadius: 0.3 }
const MEDIUM: TreeSpecies = { id: 'medium', height: 7, crownRadius: 2.6, trunkRadius: 0.22 }
const SMALL: TreeSpecies = { id: 'small', height: 3.6, crownRadius: 2.1, trunkRadius: 0.13 }
const SPECIES = [TALL, MEDIUM, SMALL]

const SITE: TreeSite = {
  poles: [[20, 0]],
  lamps: [{ at: [20, 2], height: 6.6 }],
  fixtures: [[40, 0]],
  wires: [{ from: [20, 0], to: [60, 0], height: 7.3 }],
  buried: [{ from: [80, -3], to: [80, 3], diameter: 0.6 }],
  driveways: [{ x0: 100, x1: 103.6 }],
  bayEnds: [120],
}
const codes = (at: readonly [number, number], species: TreeSpecies): string[] => violationsOf({ at, species, site: SITE }).map((violation) => violation.code)

describe('a tree beside the poles and the networks', () => {
  it('keeps its trunk 4 m off a pole', () => {
    expect(codes([22, 0], SMALL)).toContain(TREE_VIOLATION.NEAR_POLE)
    expect(codes([24.5, 3], SMALL)).not.toContain(TREE_VIOLATION.NEAR_POLE)
  })

  it('never blocks the light of a luminaire: a canopy near it stays 3 m under it', () => {
    expect(codes([21, 4], MEDIUM)).toContain(TREE_VIOLATION.BLOCKS_LAMP)
    expect(codes([21, 4], SMALL)).not.toContain(TREE_VIOLATION.BLOCKS_LAMP)
    expect(codes([30, 4], TALL)).not.toContain(TREE_VIOLATION.BLOCKS_LAMP)
  })

  it('stands 2 m off a hydrant, an inlet or a box', () => {
    expect(codes([41, 0], SMALL)).toContain(TREE_VIOLATION.NEAR_FIXTURE)
    expect(codes([43, 0], SMALL)).not.toContain(TREE_VIOLATION.NEAR_FIXTURE)
  })

  it('puts no canopy through the conductors: under the lines only a species with its top clear of them', () => {
    expect(codes([45, 2], TALL)).toContain(TREE_VIOLATION.UNDER_WIRES)
    expect(codes([45, 2], MEDIUM)).toContain(TREE_VIOLATION.UNDER_WIRES)
    expect(codes([45, 2], SMALL)).not.toContain(TREE_VIOLATION.UNDER_WIRES)
    expect(codes([45, 9], TALL)).not.toContain(TREE_VIOLATION.UNDER_WIRES)
  })

  it('keeps its roots 1 m clear of a buried pipe or duct bank', () => {
    expect(codes([80.5, 0], SMALL)).toContain(TREE_VIOLATION.OVER_BURIED)
    expect(codes([83, 0], SMALL)).not.toContain(TREE_VIOLATION.OVER_BURIED)
  })

  it('does not stand in front of a driveway, its lowered kerb, or the end of a run of bays', () => {
    expect(codes([101, 2], SMALL)).toContain(TREE_VIOLATION.AT_DRIVEWAY)
    expect(codes([99, 2], SMALL)).toContain(TREE_VIOLATION.AT_DRIVEWAY)
    expect(codes([106, 2], SMALL)).not.toContain(TREE_VIOLATION.AT_DRIVEWAY)
    expect(codes([120.4, 2], SMALL)).toContain(TREE_VIOLATION.AT_BAY_END)
    expect(TREE_RULES.poleClear).toBe(4)
  })
})

describe('the placement of the street trees', () => {
  const beds = Array.from({ length: 14 }, (_, index): [number, number, number, number] => [index * 10 - 1.5, 0.5, index * 10 + 1.5, 1.4])

  it('picks species and positions that break no rule, and leaves a bed bare where none fits', () => {
    const { trees, bare } = planTrees({ beds, species: SPECIES, site: SITE, seed: 5 })
    expect(trees.length).toBeGreaterThan(5)
    expect(validateTrees(trees, SITE)).toEqual([])
    // the bed under the pole and the bed over the duct have no tree
    expect(bare.length).toBeGreaterThan(0)
    for (const index of bare) {
      const bed = beds[index]!
      expect(SPECIES.every((species) => [0, 0.4, -0.4].every((offset) => violationsOf({ at: [(bed[0] + bed[2]) / 2 + offset, (bed[1] + bed[3]) / 2], species, site: SITE }).length > 0))).toBe(true)
    }
  })

  it('puts the small species under the wires and the tall one where the sky is open', () => {
    const { trees } = planTrees({ beds, species: SPECIES, site: SITE, seed: 5 })
    for (const tree of trees) if (tree.at[0] > 24 && tree.at[0] < 56 && Math.abs(tree.at[1]) < tree.species.crownRadius) expect(tree.species.id).toBe('small')
    expect(trees.some((tree) => tree.species.id === 'tall')).toBe(true)
  })

  it('is the same for the same seed', () => {
    const first = planTrees({ beds, species: SPECIES, site: SITE, seed: 5 })
    expect(planTrees({ beds, species: SPECIES, site: SITE, seed: 5 })).toEqual(first)
  })

  it('varies the species along the street: the ones that fit under the same wires are not one species repeated', () => {
    const wires: TreeSite = { ...SITE, wires: [{ from: [0, 0], to: [200, 0], height: 7.3 }], poles: [], lamps: [], buried: [], fixtures: [], driveways: [], bayEnds: [] }
    const small = [SMALL, { ...SMALL, id: 'small_b' }, { ...SMALL, id: 'small_c' }, { ...SMALL, id: 'small_d' }]
    const row = Array.from({ length: 16 }, (_, index): [number, number, number, number] => [index * 10, 0.5, index * 10 + 3, 1.4])
    const { trees } = planTrees({ beds: row, species: [TALL, MEDIUM, ...small], site: wires, seed: 9 })
    expect(new Set(trees.map((tree) => tree.species.id)).size).toBeGreaterThanOrEqual(3)
    expect(validateTrees(trees, wires)).toEqual([])
  })
})
