/**
 * Varredura do grupo K (docs/checklist-ajustes.md §0; regras §11, §12, §17): todo móvel da planta desenhado em tijolo (churrasqueira, edícula, bancada, lareira...). O tijolo é o
 * tijolo padrão do SDK de alvenaria (fechamentos são tijolos cortados): nenhuma laje de várias fiadas fundida num tijolo só, fora o que é piso, tampa ou painel (poucas peças,
 * pequena parte da alvenaria); e toda parte de alvenaria chega ao chão por partes que se tocam.
 */
import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import { BRICK_SIZE } from '@adatechnology/game-interactables-household'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../../src'
import { OTHER_DOMAIN_FURNITURE, PLAN_FURNITURE_WITHOUT_PIECE } from '../../src/testing'
import { fakeDocument } from '../helpers/fake-document'
import { interactives } from '../helpers/interactives'

const SIZE_TOLERANCE = 1.15
const MOST_SLABS = 16
const SLAB_SHARE = 0.25
const TOUCH = 0.01
const STANDARD_SIDES = [...BRICK_SIZE].sort((a, b) => a - b)

interface Box {
  readonly id: string
  readonly material: string
  readonly min: readonly number[]
  readonly max: readonly number[]
}

const boxesOf = (type: string): Box[] => {
  const made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, interactives, options: { chairs: false } })
  return made.spec.parts.flatMap((part) => {
    const size = (part.shape as { size?: number[] }).size
    if (!size || !part.position) return []
    return [{ id: part.id, material: part.material, min: part.position.map((v, k) => v - size[k]! / 2), max: part.position.map((v, k) => v + size[k]! / 2) }]
  })
}

const sizeOf = (box: Box): number[] => box.max.map((value, k) => value - box.min[k]!)
const volume = (box: Box): number => sizeOf(box).reduce((product, side) => product * side, 1)
const isBrickSized = (box: Box): boolean => sizeOf(box).sort((a, b) => a - b).every((side, k) => side <= STANDARD_SIDES[k]! * SIZE_TOLERANCE)
const gapBetween = (a: Box, b: Box): number => Math.max(0, ...[0, 1, 2].map((k) => Math.max(a.min[k]! - b.max[k]!, b.min[k]! - a.max[k]!)))

/** Móveis ainda desenhados em tijolo sem fiadas, com o motivo: a lista só diminui (a entrada que passar a assentar tijolo sai dela, ver o último teste). */
const SLAB_DEBT: Readonly<Record<string, string>> = {}

const types = defaultFurnitureCatalog().filter((entry) => !(((entry as { category?: string }).category ?? '') in OTHER_DOMAIN_FURNITURE)).map((entry) => entry.type).filter((type) => !(type in PLAN_FURNITURE_WITHOUT_PIECE))

describe('grupo K: a alvenaria de tijolo dos móveis da planta', () => {
  it('todo móvel de tijolo é assentado com o tijolo padrão, nunca em lajes de várias fiadas', () => {
    const wrong: string[] = []
    let withBricks = 0
    for (const type of types) {
      const masonry = boxesOf(type).filter((box) => box.material === 'brick')
      if (masonry.length === 0) continue
      withBricks++
      if (type in SLAB_DEBT) continue
      const slabs = masonry.filter((box) => !isBrickSized(box))
      const share = slabs.reduce((sum, box) => sum + volume(box), 0) / masonry.reduce((sum, box) => sum + volume(box), 0)
      if (slabs.length > MOST_SLABS || share > SLAB_SHARE) wrong.push(`${type}: ${slabs.length} de ${masonry.length} peças de tijolo não são tijolo (${(share * 100).toFixed(0)}% da alvenaria): ${slabs.slice(0, 3).map((box) => `${box.id} ${sizeOf(box).map((v) => v.toFixed(2)).join('x')}`).join(', ')}`)
    }
    expect(withBricks, 'móveis de tijolo').toBeGreaterThan(2)
    expect(wrong, `${wrong.length}:\n${wrong.join('\n')}`).toEqual([])
  })

  it('a dívida é só o que ainda é laje: o móvel que passou a assentar tijolo sai da lista', () => {
    for (const type of Object.keys(SLAB_DEBT)) {
      const masonry = boxesOf(type).filter((box) => box.material === 'brick')
      expect(masonry.some((box) => !isBrickSized(box)), `${type} já assenta tijolo: tire de SLAB_DEBT`).toBe(true)
    }
  })

  it('toda parte de alvenaria chega ao chão por partes que se tocam', () => {
    const wrong: string[] = []
    for (const type of types) {
      const boxes = boxesOf(type)
      if (!boxes.some((box) => box.material === 'brick')) continue
      const reached = new Set(boxes.filter((box) => box.min[1]! <= TOUCH).map((box) => box.id))
      for (let grew = true; grew; ) {
        grew = false
        for (const box of boxes) {
          if (reached.has(box.id) || !boxes.some((other) => reached.has(other.id) && gapBetween(box, other) <= TOUCH)) continue
          reached.add(box.id)
          grew = true
        }
      }
      const apart = boxes.filter((box) => box.material === 'brick' && !reached.has(box.id)).map((box) => box.id)
      if (apart.length > 0) wrong.push(`${type}: ${apart.length} parte(s) de tijolo no ar (${apart.slice(0, 4).join(', ')})`)
    }
    expect(wrong, `${wrong.length}:\n${wrong.join('\n')}`).toEqual([])
  })
})
