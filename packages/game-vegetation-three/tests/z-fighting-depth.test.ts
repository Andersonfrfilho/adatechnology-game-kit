import { buildLot, generate, scatter } from '@adatechnology/game-vegetation'
import type { Placement } from '@adatechnology/game-vegetation'
import { createLotObject, createPlantObject, createVegetationMaterials } from '@adatechnology/game-vegetation/three'
import { listIds, toSpec } from '@adatechnology/game-vegetation-species'
import { coincidentFacesOf, describeCoincidentFaces, GAME_DEPTH_PRECISION } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

/**
 * No plant flickers: two faces nearly parallel (under 2°), overlapping and closer than the depth buffer tells apart at game distance
 * (`GAME_DEPTH_PRECISION`, the tolerance of the house sweep) z-fight. Every species at several seeds, and the lots the house builds out of
 * them: a hedge run (one plant every 0.55 m, as the floor plan lays a hedge) and full planters (the floor plan's scatter). Rule: `CLAUDE.md` §13.
 */
const SEEDS = [1, 2, 3]
const HEDGE_SPACING = 0.55
const PLANTERS: readonly (readonly string[])[] = [
  ['rose_bush_red', 'rose_bush_pink', 'rose_bush_white', 'marigold', 'periwinkle_pink', 'periwinkle_white', 'daisy'],
  ['lawn_tuft', 'wild_flowers'],
]
const materials = createVegetationMaterials(THREE)
type Root = Parameters<typeof coincidentFacesOf>[0]

const fightsOf = (root: Root): string[] => {
  const hits = coincidentFacesOf(root, { depth: GAME_DEPTH_PRECISION, maxHits: 50 })
  return hits.length > 0 ? [describeCoincidentFaces(hits, 3)] : []
}

/** A lot at both qualities: the house builds them at 'game' (LOD1, small plants at LOD2), a close view at 'high'. */
const lotFights = (placements: Placement[], seed: number): string[] =>
  (['high', 'game'] as const).flatMap((quality) => fightsOf(createLotObject(THREE, buildLot(placements, toSpec, { seed, quality }), materials) as Root).map((fight) => `${quality}: ${fight}`))

describe('z-fighting at game depth precision', () => {
  it('no species has faces that fight, at any seed', async () => {
    const problems: string[] = []
    for (const id of listIds()) {
      for (const seed of SEEDS) {
        const plant = generate(toSpec(id), { seed, species: id })
        for (const fight of fightsOf(createPlantObject(THREE, plant, materials) as Root)) problems.push(`${id} seed ${seed}: ${fight}`)
      }
      await new Promise((resolve) => setImmediate(resolve)) // a long catalog must not starve the test runner
    }
    expect(problems, problems.join('\n')).toEqual([])
  }, 600_000)

  it('a hedge run has no faces that fight where its plants meet', () => {
    const problems: string[] = []
    for (const id of listIds().filter((species) => species.includes('hedge'))) {
      for (const seed of SEEDS) {
        const placements = Array.from({ length: 6 }, (_, i): Placement => ({ species: id, x: i * HEDGE_SPACING, z: 0, ry: 0, scale: 1, seed: seed * 100 + i }))
        for (const fight of lotFights(placements, seed)) problems.push(`${id} seed ${seed}: ${fight}`)
      }
    }
    expect(problems, problems.join('\n')).toEqual([])
  }, 300_000)

  it('a full planter has no faces that fight between its plants', () => {
    const problems: string[] = []
    PLANTERS.forEach((species, index) => {
      for (const seed of SEEDS) {
        const placements = scatter({ rect: { x: 0, z: 0, w: 1.76, d: 0.56 } }, [{ species: [...species], density: 4.5, minDistance: 0.32, scale: [0.85, 1.15], prefer: 'any' }], { seed: `planter|${index}|${seed}` })
        for (const fight of lotFights(placements, seed)) problems.push(`planter ${index} seed ${seed}: ${fight}`)
      }
    })
    expect(problems, problems.join('\n')).toEqual([])
  }, 300_000)
})
