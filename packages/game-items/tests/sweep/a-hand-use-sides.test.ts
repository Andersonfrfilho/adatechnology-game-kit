/**
 * Varredura do grupo A (docs/checklist-ajustes.md §0 e §9): todo uso de item na mão tem versão destro e canhoto. As chaves de `hand-uses.json`
 * estão no quadro do olho para a mão direita; a versão da mão esquerda é o espelho (x da posição trocado, giro em y e z invertido). A falha lista
 * cada uso sem a versão da mão esquerda.
 */
import { describe, expect, it } from 'vitest'

import { HAND_USE_SHOULDER, HAND_USE_SHOULDERS, HAND_USES, aimHandUse, handUseForSide } from '../../src'

const close = (a: readonly number[], b: readonly number[]): boolean => a.every((v, i) => Math.abs(v - b[i]!) < 1e-9)

describe('grupo A: todo uso de item na mão tem versão destro e canhoto', () => {
  it('handUseForSide(def, "L") é o espelho de cada uso', () => {
    const wrong: string[] = []
    for (const def of HAND_USES) {
      const right = handUseForSide(def, 'R')
      const left = handUseForSide(def, 'L')
      const mirrored = def.keys.every((key, i) => {
        const l = left.keys[i]
        return l !== undefined && close(l.position, [-key.position[0], key.position[1], key.position[2]]) && close(l.rotation, [key.rotation[0], -key.rotation[1], -key.rotation[2]])
      })
      if (!mirrored || left.keys.length !== def.keys.length) wrong.push(`${def.id} (mão esquerda não é o espelho)`)
      if (JSON.stringify(right) !== JSON.stringify(def)) wrong.push(`${def.id} (mão direita mudou)`)
    }
    expect(wrong, `${wrong.length} de ${HAND_USES.length} usos sem versão canhota:\n${wrong.join('\n')}`).toEqual([])
  })

  it('o ombro do alcance existe para os dois lados, e o alcance da mão esquerda é o espelho do da direita', () => {
    expect(HAND_USE_SHOULDERS.L).toEqual([-HAND_USE_SHOULDER[0], HAND_USE_SHOULDER[1], HAND_USE_SHOULDER[2]])
    const wrong: string[] = []
    for (const def of HAND_USES.filter((use) => use.keys.some((key) => key.reach))) {
      const far: [number, number, number] = [0.9, -0.1, -1.2]
      const right = aimHandUse(def, far, 'R')
      const left = aimHandUse(handUseForSide(def, 'L'), [-far[0], far[1], far[2]], 'L')
      const mirrored = handUseForSide(right, 'L')
      if (JSON.stringify(left.keys.map((key) => key.position.map((v) => v.toFixed(6)))) !== JSON.stringify(mirrored.keys.map((key) => key.position.map((v) => v.toFixed(6))))) wrong.push(def.id)
    }
    expect(wrong, `${wrong.length} usos com alcance que não espelha: ${wrong.join(', ')}`).toEqual([])
  })
})
