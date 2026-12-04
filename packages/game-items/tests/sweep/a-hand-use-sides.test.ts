/**
 * Varredura do grupo A (docs/checklist-ajustes.md §0 e §9): todo uso de item na mão tem versão destro e canhoto. As chaves de `hand-uses.json`
 * estão no quadro do olho para a mão direita; a versão da mão esquerda é o espelho (x da posição trocado, giro em y e z invertido). A falha lista
 * cada uso sem a versão da mão esquerda.
 */
import { describe, expect, it } from 'vitest'

import * as api from '../../src'
import type { HandUseDef } from '../../src'

type HandUseForSide = (def: HandUseDef, side: 'R' | 'L') => HandUseDef
const handUseForSide = (api as Record<string, unknown>)['handUseForSide'] as HandUseForSide | undefined

const close = (a: readonly number[], b: readonly number[]): boolean => a.every((v, i) => Math.abs(v - b[i]!) < 1e-9)

describe('grupo A: todo uso de item na mão tem versão destro e canhoto', () => {
  it('handUseForSide(def, "L") é o espelho de cada uso', () => {
    const wrong: string[] = []
    for (const def of api.HAND_USES) {
      if (!handUseForSide) {
        wrong.push(`${def.id} (sem versão canhota)`)
        continue
      }
      const right = handUseForSide(def, 'R')
      const left = handUseForSide(def, 'L')
      const mirrored = def.keys.every((key, i) => {
        const l = left.keys[i]
        return l !== undefined && close(l.position, [-key.position[0], key.position[1], key.position[2]]) && close(l.rotation, [key.rotation[0], -key.rotation[1], -key.rotation[2]])
      })
      if (!mirrored || left.keys.length !== def.keys.length) wrong.push(`${def.id} (mão esquerda não é o espelho)`)
      if (JSON.stringify(right) !== JSON.stringify(def)) wrong.push(`${def.id} (mão direita mudou)`)
    }
    expect(wrong, `${wrong.length} de ${api.HAND_USES.length} usos sem versão canhota:\n${wrong.join('\n')}`).toEqual([])
  })

  it('o ombro do alcance existe para os dois lados', () => {
    const shoulders = (api as Record<string, unknown>)['HAND_USE_SHOULDERS'] as Record<'R' | 'L', readonly number[]> | undefined
    expect(shoulders?.L, 'HAND_USE_SHOULDERS.L: o alcance só conhece o ombro direito').toEqual([-api.HAND_USE_SHOULDER[0], api.HAND_USE_SHOULDER[1], api.HAND_USE_SHOULDER[2]])
  })
})
