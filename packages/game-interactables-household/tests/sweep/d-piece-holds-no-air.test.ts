/**
 * Varredura do grupo D (docs/checklist-ajustes.md §5, casinha do cachorro: "telhado e paredes ficam em pé sobre partes já destruídas"; regra §12). Uma peça de destruição
 * é desenhada e cai como um bloco só: se ela junta o que não se toca, a parte solta fica parada no ar quando o vizinho em que se apoiava quebra (a tábua do alto da
 * casinha ia junto com o piso). Todo tipo do catálogo da casa: nenhuma peça tem dois grupos separados do seu desenho encostados em outras peças.
 */
import { describe, expect, it } from 'vitest'

import { createHouseholdAssemblies } from '../../src'
import types from '../../src/data/types.json'
import { boxGap } from '../../src/assembly/geometry'
import type { RecordedPrimitive } from '../../src/assembly/geometry'

/** Folga de toque (m), a mesma com que a montagem agrupa. */
const TOUCH = 0.01

/** Os grupos de primitivas de uma peça que se encostam, ligação por ligação. */
const groupsOf = (indices: readonly number[], statics: readonly RecordedPrimitive[]): number[][] => {
  const left = new Set(indices)
  const groups: number[][] = []
  for (const first of indices) {
    if (!left.delete(first)) continue
    const group = [first]
    for (let k = 0; k < group.length; k++)
      for (const other of [...left])
        if (boxGap(statics[group[k]!]!.aabb, statics[other]!.aabb) <= TOUCH) {
          left.delete(other)
          group.push(other)
        }
    groups.push(group)
  }
  return groups
}

const assemblies = createHouseholdAssemblies()
const ids = (types as { readonly types?: readonly { readonly id: string }[] }).types ?? (types as unknown as readonly { readonly id: string }[])

describe('grupo D: nenhuma peça junta o que não se toca', () => {
  it.each(ids.map((type) => type.id))('%s', (type) => {
    const { pieces, statics } = assemblies.assemble('en', type)
    const solid = pieces.flatMap((piece) => piece.indices.map((index) => ({ piece: piece.id, index })))
    const touchesAnother = (piece: string, group: readonly number[]): boolean =>
      group.some((index) => solid.some((other) => other.piece !== piece && boxGap(statics[index]!.aabb, statics[other.index]!.aabb) <= TOUCH))
    const wrong = pieces.filter((piece) => groupsOf(piece.indices, statics).filter((group) => touchesAnother(piece.id, group)).length > 1).map((piece) => piece.id)
    expect(wrong).toEqual([])
  })
})
