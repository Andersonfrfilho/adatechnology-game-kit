/**
 * Varredura do grupo I (docs/checklist-ajustes.md §0, §8.7, §9.3, §5: sem profundidade, caixa maciça em vez de casca). O que guarda coisa ou água dentro
 * (banheira, tanque, piscina, pia, lixeira, cesto, caixote, máquina de lavar, caixa d'água) é casca com interior: o meio do vão, acima do fundo, não fica
 * dentro de nenhuma parte sólida. Percorre todo o catálogo de móveis; a falha lista cada móvel maciço por dentro e a parte que enche o vão.
 */
import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../../src'
import { fakeDocument } from '../helpers/fake-document'

const catalog = defaultFurnitureCatalog()
const VESSEL = /(^|_)(tub|pool|washbasin|basin|sink|bin|hamper|crate|washing_machine|water_tank|bathtub|trough)(_|$)/

type PartLike = { readonly id: string; readonly shape: { readonly kind: string; readonly size?: readonly number[]; readonly radius?: number; readonly height?: number }; readonly position?: readonly number[] }
const contains = (part: PartLike, point: readonly [number, number, number]): boolean => {
  const [px, py, pz] = part.position ?? [0, 0, 0]
  const [x, y, z] = [point[0] - (px ?? 0), point[1] - (py ?? 0), point[2] - (pz ?? 0)]
  if (part.shape.size) return Math.abs(x) < part.shape.size[0]! / 2 && Math.abs(y) < part.shape.size[1]! / 2 && Math.abs(z) < part.shape.size[2]! / 2
  const radius = part.shape.radius ?? 0
  return Math.hypot(x, z) < radius && Math.abs(y) < (part.shape.height ?? 0) / 2
}

describe('grupo I: o que guarda coisa dentro é oco', () => {
  it('o meio do vão de todo recipiente do catálogo é vazio', () => {
    const wrong: string[] = []
    const vessels = catalog.filter((entry) => VESSEL.test(entry.type))
    for (const entry of vessels) {
      const made = furnitureSpec(THREE, entry.type, { vegetationSpecies: defaultVegetationSpecies(), catalog, document: fakeDocument, options: { chairs: false } })
      const parts = made.spec.parts as readonly PartLike[]
      const top = Math.max(...parts.map((part) => (part.position?.[1] ?? 0) + (part.shape.size ? part.shape.size[1]! / 2 : (part.shape.height ?? 0) / 2)))
      const bottom = Math.min(...parts.map((part) => (part.position?.[1] ?? 0) - (part.shape.size ? part.shape.size[1]! / 2 : (part.shape.height ?? 0) / 2)))
      // logo abaixo da borda: o vão de uma pia é raso, o de uma banheira é fundo, e os dois começam na borda
      const inside: [number, number, number] = [0, top - Math.min(0.08, (top - bottom) * 0.25), 0]
      const filling = parts.filter((part) => contains(part, inside))
      if (filling.length > 0) wrong.push(`${entry.type}: o vão está cheio por ${filling.map((part) => part.id).join(', ')}`)
    }
    expect(vessels.length).toBeGreaterThan(5)
    expect(wrong, `${wrong.length} de ${vessels.length} recipientes maciços por dentro:\n${wrong.join('\n')}`).toEqual([])
  })
})
