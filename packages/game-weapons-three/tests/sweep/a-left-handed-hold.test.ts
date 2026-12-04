/**
 * Varredura do grupo A (docs/checklist-ajustes.md §0 e §9, requisito do dono: toda animação tem versão destro e canhoto, conforme a escolha do
 * jogador). Toda arma do catálogo tem a pegada do canhoto: a mão esquerda no espelho de onde a direita segura, e a direita no espelho de onde a
 * esquerda apoia. A falha lista cada arma sem a versão canhota.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import * as handHold from '../../src/fx/hand-hold'
import type { HandAnchor, Hold } from '../../src/fx/hand-hold'
import { MODEL_ENTRIES, buildWeaponModelById } from '../../src/models'

type HandedHold = (hold: Hold, side: 'R' | 'L') => Hold
const handedHold = (handHold as Record<string, unknown>)['handedHold'] as HandedHold | undefined

const sameAnchor = (a: HandAnchor | null, b: HandAnchor | null): boolean => {
  if (!a || !b) return a === b
  return a.part === b.part && a.offset.distanceTo(b.offset) < 1e-6 && Math.abs(Math.abs(a.quaternion.dot(b.quaternion)) - 1) < 1e-6
}

describe('grupo A: toda arma tem pegada de canhoto', () => {
  it('handedHold(hold, "L") troca as mãos pelo espelho em todas as armas', () => {
    const wrong: string[] = []
    const ids = Object.keys(MODEL_ENTRIES)
    for (const id of ids) {
      const model = buildWeaponModelById(THREE, id)
      if (!model) continue
      const hold = handHold.holdOfModel(THREE, model, 1)
      if (!handedHold) {
        wrong.push(`${id} (sem versão canhota)`)
        continue
      }
      const left = handedHold(hold, 'L')
      const mirroredRight = hold.right ? handHold.mirrorAnchor(hold.right) : null
      const mirroredLeft = hold.left ? handHold.mirrorAnchor(hold.left) : null
      if (!sameAnchor(left.left, mirroredRight) || !sameAnchor(left.right, mirroredLeft)) wrong.push(`${id} (mãos não espelhadas)`)
      if (handedHold(hold, 'R') !== hold && !sameAnchor(handedHold(hold, 'R').right, hold.right)) wrong.push(`${id} (destro mudou)`)
    }
    expect(wrong, `${wrong.length} de ${ids.length} armas sem pegada de canhoto:\n${wrong.join('\n')}`).toEqual([])
  })
})
