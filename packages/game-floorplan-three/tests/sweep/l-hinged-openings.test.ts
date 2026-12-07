/**
 * Varredura do grupo L (tampa que flutua, sem dobradiça). Toda tampa, porta ou escotilha que gira, de todo móvel do catálogo, gira em torno de um eixo que passa
 * por uma parte do corpo (a dobradiça está na borda do próprio móvel, não no ar): a distância do pivô à parte fixa mais próxima é no máximo `HINGE_REACH`.
 * A falha lista cada móvel e a abertura.
 */
import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../../src'
import { fakeDocument } from '../helpers/fake-document'

const catalog = defaultFurnitureCatalog()
const HINGE_REACH = 0.03

type PartLike = { readonly id: string; readonly shape: { readonly kind: string; readonly size?: readonly number[]; readonly radius?: number; readonly height?: number }; readonly position: readonly number[] }
const halfSize = (part: PartLike): [number, number, number] => (part.shape.size ? [part.shape.size[0]! / 2, part.shape.size[1]! / 2, part.shape.size[2]! / 2] : [part.shape.radius ?? 0, (part.shape.height ?? 0) / 2, part.shape.radius ?? 0])
const distanceTo = (part: PartLike, point: readonly number[]): number => {
  const half = halfSize(part)
  const outside = [0, 1, 2].map((axis) => Math.max(0, Math.abs(point[axis]! - part.position[axis]!) - half[axis]!))
  return Math.hypot(outside[0]!, outside[1]!, outside[2]!)
}

const tryMake = (type: string): ReturnType<typeof furnitureSpec> | null => {
  try {
    return furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog, document: fakeDocument, options: { chairs: false } })
  } catch {
    return null
  }
}

describe('grupo L: toda tampa que gira tem a dobradiça no corpo do móvel', () => {
  it('o pivô de cada abertura rotativa encosta numa parte fixa', () => {
    const wrong: string[] = []
    let checked = 0
    for (const entry of catalog) {
      const made = tryMake(entry.type)
      if (!made) continue
      const fixed = (made.spec.parts as readonly PartLike[]).filter((part) => !made.openings.some((opening) => opening.parts.includes(part.id)))
      for (const opening of made.openings) {
        if (opening.kind !== 'lid') continue
        checked++
        const nearest = Math.min(...fixed.map((part) => distanceTo(part, opening.pivot)))
        if (!(nearest <= HINGE_REACH)) wrong.push(`${entry.type}/${opening.id}: o pivô fica a ${nearest.toFixed(3)} m do corpo (dobradiça no ar)`)
      }
    }
    expect(checked).toBeGreaterThanOrEqual(2)
    expect(wrong, `${wrong.length} de ${checked} aberturas sem dobradiça no corpo:\n${wrong.join('\n')}`).toEqual([])
  })
})
