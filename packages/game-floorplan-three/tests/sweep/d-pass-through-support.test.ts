/**
 * Varredura do grupo D (docs/checklist-ajustes.md §8.3, mesa de jantar redonda: "quebrei a base e o tampo não caiu"; regra §12). Uma parte presa em cima de um pé
 * (a coluna da mesa no disco da base) apoia-se nele, não no chão: se ela atravessa o pé e encosta no chão por baixo dele, quebrar o pé não tira nada do lugar, porque a
 * coluna continua no chão. Todo móvel do catálogo: nenhuma parte unida a uma parte mais baixa, as duas no chão, passa por dentro dela até o chão.
 */
import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../../src'
import { OTHER_DOMAIN_FURNITURE, PLAN_FURNITURE_WITHOUT_PIECE } from '../../src/testing'
import { fakeDocument } from '../helpers/fake-document'
import { interactives } from '../helpers/interactives'

type Shape = { readonly kind: string; readonly size?: readonly number[]; readonly radius?: number; readonly height?: number }
type PartLike = { readonly id: string; readonly shape: Shape; readonly position?: readonly number[]; readonly rotation?: readonly number[] }
type JointLike = { readonly a: string; readonly b: string }
type Extent = { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z0: number; readonly z1: number }

/** Rente ao chão (m): a base de uma parte que se apoia no piso. */
const ON_FLOOR = 0.005
/** Folga da pegada (m): a parte de cima cabe na de baixo com esta margem. */
const INSIDE = 0.001

const extentOf = (part: PartLike): Extent | undefined => {
  // uma parte girada não tem caixa alinhada confiável aqui: fica fora desta guarda
  if (part.rotation?.some((angle) => Math.abs(angle) > 1e-6)) return undefined
  const [x = 0, y = 0, z = 0] = part.position ?? []
  const half = part.shape.size ? part.shape.size.map((side) => side / 2) : [part.shape.radius ?? 0, (part.shape.height ?? 0) / 2, part.shape.radius ?? 0]
  const [hx = 0, hy = 0, hz = 0] = half
  return { x0: x - hx, x1: x + hx, y0: y - hy, y1: y + hy, z0: z - hz, z1: z + hz }
}

const footprintInside = (inner: Extent, outer: Extent): boolean =>
  inner.x0 >= outer.x0 - INSIDE && inner.x1 <= outer.x1 + INSIDE && inner.z0 >= outer.z0 - INSIDE && inner.z1 <= outer.z1 + INSIDE

const types = defaultFurnitureCatalog()
  .filter((entry) => !(((entry as { category?: string }).category ?? '') in OTHER_DOMAIN_FURNITURE))
  .map((entry) => entry.type)
  .filter((type) => !(type in PLAN_FURNITURE_WITHOUT_PIECE))

/** As partes de um móvel que atravessam o pé a que estão presas e se apoiam no chão por baixo dele. */
const passingThrough = (type: string): string[] => {
  let made: ReturnType<typeof furnitureSpec>
  try {
    made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, interactives, options: { chairs: false } })
  } catch {
    return []
  }
  const parts = new Map((made.spec.parts as readonly PartLike[]).map((part) => [part.id, part]))
  const found: string[] = []
  for (const joint of made.spec.joints as readonly JointLike[]) {
    for (const [upperId, footId] of [[joint.a, joint.b], [joint.b, joint.a]] as const) {
      const upper = parts.get(upperId)
      const foot = parts.get(footId)
      const up = upper && extentOf(upper)
      const low = foot && extentOf(foot)
      if (!up || !low) continue
      // as duas no chão, o pé mais baixo que a parte e a pegada da parte dentro da do pé: a parte passa pelo pé inteiro até o chão
      if (Math.abs(up.y0) > ON_FLOOR || Math.abs(low.y0) > ON_FLOOR || low.y1 >= up.y1 || !footprintInside(up, low)) continue
      found.push(`${upperId} atravessa ${footId} (${up.y0.toFixed(3)}–${up.y1.toFixed(3)} m dentro de ${low.y0.toFixed(3)}–${low.y1.toFixed(3)} m)`)
    }
  }
  return found
}

describe('grupo D: o que se apoia num pé não atravessa o pé até o chão', () => {
  it('todo móvel do catálogo', () => {
    const wrong = types.flatMap((type) => passingThrough(type).map((why) => `${type}: ${why}`))
    expect(wrong, `${wrong.length} partes apoiadas no chão através do próprio pé:\n${wrong.join('\n')}`).toEqual([])
  })
})
