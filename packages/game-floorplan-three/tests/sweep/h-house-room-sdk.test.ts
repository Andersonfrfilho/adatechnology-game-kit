/**
 * Varredura do grupo H (docs/checklist-ajustes.md §0, §8.6: peça fora do SDK, repetida ou que nem devia estar na sala). Todo caso do catálogo da casa
 * que a sala da casa completa (`?area=house_complete`) põe:
 * - um objeto real aparece uma vez: as variações de tamanho de um mesmo móvel (mesa de escritório e mesa de escritório grande, as quatro piscinas)
 *   são o mesmo objeto, não peças repetidas;
 * - planta, árvore e arbusto vêm do SDK de plantas (`game-vegetation-species`), nunca do desenho local de móveis.
 * A falha lista cada caso afetado.
 */
import { defaultFurnitureCatalog, defaultHouseCatalogueContent } from '@adatechnology/game-kit-defaults'
import { describe, expect, it } from 'vitest'

import { houseCatalogueCases } from '../../src/testing'

const cases = houseCatalogueCases(defaultHouseCatalogueContent())
const inRoom = cases.filter((entry) => entry.inRoom)
const categoryOf = new Map(defaultFurnitureCatalog().map((entry) => [entry.type, (entry as { category?: string }).category ?? entry.type]))
/** O sufixo de variação de tamanho ou formato de um mesmo móvel. */
const VARIANT = /_(small|large|medium|round)$/
const PLANTS = new Set(['tree', 'shrub', 'plant', 'planter_bed', 'garden_bed'])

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
})
