/**
 * Varredura do grupo F (docs/checklist-ajustes.md §0, §8.2, §5: peça que quebra e volta). Vidro, espelho, tela, imagem e quadro desenhados como uma
 * camada à parte voltam depois que a peça quebra, porque a destruição só some com o que está ligado a uma parte. Todo móvel do catálogo: toda malha
 * desenhada pertence a uma parte do destrutível (`userData.destructionPart`), inclusive o reflexo do espelho e a imagem da tela; e toda parte que se
 * vê pela frente (espelho, vidro, tela) é peça de vidro. A falha lista cada móvel e as malhas soltas.
 */
import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../../src'
import { OTHER_DOMAIN_FURNITURE, PLAN_FURNITURE_WITHOUT_PIECE } from '../../src/testing'
import { fakeDocument } from '../helpers/fake-document'
import { interactives } from '../helpers/interactives'

const catalog = defaultFurnitureCatalog()
/** Móveis com face de vidro (espelho, quadro com vidro, tela): a face é uma parte de vidro. */
const GLASS_FACED = /mirror|picture|^tv(_large)?$/

describe('grupo F: nada desenhado fica fora da destruição', () => {
  it('toda malha de todo móvel pertence a uma parte do destrutível', () => {
    const wrong: string[] = []
    for (const entry of catalog) {
      if (entry.type in PLAN_FURNITURE_WITHOUT_PIECE || ((entry as { category?: string }).category ?? '') in OTHER_DOMAIN_FURNITURE) continue
      const made = furnitureSpec(THREE, entry.type, { vegetationSpecies: defaultVegetationSpecies(), catalog, document: fakeDocument, interactives, options: { chairs: false } })
      const root = made.build(THREE)
      const parts = new Set(made.spec.parts.map((part) => part.id))
      const loose: string[] = []
      root.traverse((node) => {
        if (!(node as THREE.Mesh).isMesh) return
        const part = node.userData.destructionPart as string | undefined
        if (!part || !parts.has(part)) loose.push(node.name || node.type)
      })
      if (loose.length > 0) wrong.push(`${entry.type}: ${loose.join(', ')}`)
      if (GLASS_FACED.test(entry.type) && !made.spec.parts.some((part) => part.material === 'glass' || part.material === 'tempered_glass')) wrong.push(`${entry.type}: a face não é peça de vidro (${made.spec.parts.map((part) => `${part.id}:${part.material}`).join(', ')})`)
    }
    expect(wrong, `${wrong.length} falhas de camada fora da destruição:\n${wrong.join('\n')}`).toEqual([])
  })
})
