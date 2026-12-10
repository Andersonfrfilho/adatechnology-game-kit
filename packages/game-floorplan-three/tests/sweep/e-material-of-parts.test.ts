/**
 * Varredura do grupo E (docs/checklist-ajustes.md §0, §5, §8.4: o estrago não segue o material). O estrago sai do material da peça (furo, lasca, rasgo
 * por material): uma peça desenhada como `plain` cai no plástico por omissão, e a churrasqueira, o cesto e o resto passam a estilhaçar em placas de
 * plástico. Todo móvel do catálogo diz o material real de cada peça (o `material` ou `partMaterials` do catálogo, ou um desenho que já nomeia o
 * material); nenhuma peça fica com o plástico de omissão. A falha lista cada móvel e as peças sem material real.
 */
import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../../src'
import { OTHER_DOMAIN_FURNITURE, PLAN_FURNITURE_WITHOUT_PIECE } from '../../src/testing'
import { fakeDocument } from '../helpers/fake-document'
import { interactives } from '../helpers/interactives'

const catalog = defaultFurnitureCatalog()
type Entry = (typeof catalog)[number] & { readonly material?: string; readonly partMaterials?: Readonly<Record<string, string>> }

describe('grupo E: toda peça de móvel tem o material real', () => {
  it('nenhuma peça fica com o plástico de omissão do desenho "plain"', () => {
    const wrong: string[] = []
    for (const entry of catalog as readonly Entry[]) {
      // a car, a motorcycle, a bicycle are pieces of another SDK (game-vehicles): their material is that SDK's, the plan's drawing only stands in for them
      if (entry.type in PLAN_FURNITURE_WITHOUT_PIECE || Object.hasOwn(OTHER_DOMAIN_FURNITURE, (entry as { category?: string }).category ?? '')) continue
      const made = furnitureSpec(THREE, entry.type, { vegetationSpecies: defaultVegetationSpecies(), catalog, document: fakeDocument, interactives, options: { chairs: false } })
      const fallback = made.spec.parts.filter((part) => part.id.startsWith('plain_') && part.material === 'plastic' && entry.material !== 'plastic' && entry.partMaterials?.[part.id] !== 'plastic')
      if (fallback.length > 0) wrong.push(`${entry.type}: ${fallback.map((part) => part.id).join(', ')}`)
    }
    expect(wrong, `${wrong.length} de ${catalog.length} móveis com peça no plástico de omissão:\n${wrong.join('\n')}`).toEqual([])
  })
})
