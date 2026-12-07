/**
 * Varredura do grupo H (docs/checklist-ajustes.md §0, §8.6: peça fora do SDK, repetida ou que nem devia estar na sala). Todo caso do catálogo da casa
 * que a sala da casa completa (`?area=house_complete`) põe:
 * - um objeto real aparece uma vez: as variações de tamanho de um mesmo móvel (mesa de escritório e mesa de escritório grande, as quatro piscinas)
 *   são o mesmo objeto, não peças repetidas;
 * - planta, árvore e arbusto vêm do SDK de plantas (`game-vegetation-species`), nunca do desenho local de móveis.
 * A falha lista cada caso afetado.
 */
import { kitOriginOf } from '@adatechnology/game-contracts'
import { defaultFurnitureCatalog, defaultHouseCatalogueContent, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../../src'
import { houseCatalogueCases } from '../../src/testing'
import { houseVegetationMaps } from '../../src/vegetation/house-species'
import { fakeDocument } from '../helpers/fake-document'

const cases = houseCatalogueCases(defaultHouseCatalogueContent())
const inRoom = cases.filter((entry) => entry.inRoom)
const categoryOf = new Map(defaultFurnitureCatalog().map((entry) => [entry.type, (entry as { category?: string }).category ?? entry.type]))
/** O sufixo de variação de tamanho ou formato de um mesmo móvel. */
const VARIANT = /_(small|large|medium|round)$/
const PLANTS = new Set(['tree', 'shrub', 'plant', 'planter_bed', 'garden_bed'])
/** O nome de um tipo que é planta (inglês, como os tipos do catálogo). */
const PLANT_WORDS = /tree|plant|shrub|palm|hedge|tuft|clump|fern|cactus|succulent|flower|grass|bush|vine|outdoor_pot/
/** Alvenaria de canteiro: a caixa é da casa; as plantas dela são espécies do SDK, espalhadas na terra pela vegetação da casa. */
const PLANTER_MASONRY = new Set(['planter_bed', 'planter_bed_small', 'garden_bed'])
/** Todo tipo de planta: os do catálogo de móveis e os que a casa mapeia para uma espécie. */
const PLANT_TYPES = [...new Set([...defaultFurnitureCatalog().map((entry) => entry.type), ...Object.keys(houseVegetationMaps().VEG_MAP)])]
  .filter((type) => PLANT_WORDS.test(type) && !PLANTER_MASONRY.has(type) && !/^garden_bench$/.test(type))
  .sort()

describe('grupo H: a sala da casa completa só tem peças do SDK, uma de cada', () => {
  it('cada objeto real aparece uma vez (variações de tamanho não se repetem)', () => {
    const byCategory = new Map<string, string[]>()
    for (const entry of inRoom.filter((candidate) => candidate.source === 'furniture')) {
      const category = entry.type.replace(VARIANT, '')
      byCategory.set(category, [...(byCategory.get(category) ?? []), entry.type])
    }
    const repeated = [...byCategory].filter(([, types]) => types.length > 1).map(([category, types]) => `${category}: ${types.join(', ')}`)
    expect(repeated, `${repeated.length} objetos repetidos na sala:\n${repeated.join('\n')}`).toEqual([])
  })

  it('planta vem do SDK de plantas, não do desenho local', () => {
    const local = inRoom.filter((entry) => entry.source === 'furniture' && PLANTS.has(categoryOf.get(entry.type) ?? '')).map((entry) => `furniture:${entry.type}`)
    const missing = cases.filter((entry) => entry.source === 'vegetation' && !entry.inRoom).map((entry) => `vegetation:${entry.type} fora da sala`)
    const wrong = [...local, ...missing]
    expect(wrong, `${wrong.length} plantas fora do SDK de plantas:\n${wrong.join('\n')}`).toEqual([])
  })

  it('todo tipo de planta é desenhado e montado pelo SDK de plantas, nunca por um construtor local (dono, 2026-12-07)', () => {
    expect(PLANT_TYPES.length).toBeGreaterThan(10)
    const wrong: string[] = []
    for (const type of PLANT_TYPES) {
      if (!houseVegetationMaps().VEG_MAP[type]?.length) wrong.push(`${type}: sem espécie no mapa da casa`)
      for (const seed of [1, 2, 3]) {
        let made: ReturnType<typeof furnitureSpec>
        try {
          made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), seed, document: fakeDocument })
        } catch (error) {
          wrong.push(`${type} (semente ${seed}): ${(error as Error).message}`)
          continue
        }
        const origin = kitOriginOf(made.build(THREE))
        if (origin?.owner !== 'game-vegetation') wrong.push(`${type} (semente ${seed}): desenhado por ${origin?.owner ?? 'construtor local'}`)
        if (made.spec.parts.length === 0) wrong.push(`${type} (semente ${seed}): sem peças`)
      }
    }
    expect(wrong, `${wrong.length} plantas fora do SDK de plantas:\n${wrong.join('\n')}`).toEqual([])
  })
})
