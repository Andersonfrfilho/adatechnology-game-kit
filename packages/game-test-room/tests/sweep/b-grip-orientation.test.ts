/**
 * Varredura do grupo B (docs/checklist-ajustes.md §0, §9.1: a mão e o item torcidos na pegada). Um item que fica de pé (garrafa, lata, copo, pote,
 * prato, todo item com líquido) é carregado de pé em qualquer mão: o +y dele aponta para cima, nunca de lado ou de cabeça para baixo. Percorre todo
 * o catálogo; a falha lista cada item e o ângulo do seu "para cima" contra o mundo.
 */
import { describe, expect, it } from 'vitest'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { standsUpright } from '@adatechnology/game-items'
import { gripOfItem, itemPoseInHand, rotateVector } from '@adatechnology/game-player'

import { oneHandCarryPose } from '../../src/carry-poses'

/** Independente do SDK: o que fica de pé no mundo real (o teste não lê a lista que corrige). */
const UPRIGHT_SHAPES = new Set(['bottle', 'can', 'cup', 'jar', 'dish'])
const MAX_TILT = (30 * Math.PI) / 180

type GoodsRow = (typeof GOODS_ITEMS)[number] & { readonly shape?: string; readonly fluid?: unknown }
/** Seco e muito mais comprido que alto (uma raiz, um peixe, uma barra desenhados como lata) fica deitado; o prato fica sempre de face. */
const liesOnItsSide = (item: GoodsRow): boolean => item.shape !== 'dish' && Math.max(item.size[0] ?? 0, item.size[2] ?? 0) > 2 * (item.size[1] ?? 0)
const upright = (GOODS_ITEMS as readonly GoodsRow[]).filter((item) => item.fluid !== undefined || (UPRIGHT_SHAPES.has(item.shape ?? '') && !liesOnItsSide(item)))

describe('grupo B: item de pé é carregado de pé', () => {
  for (const hand of ['R', 'L'] as const) {
    for (const yaw of [0, 1.2]) {
      it(`mão ${hand}, rumo ${yaw}: o "para cima" de todo item de pé fica para cima`, () => {
        const wrong: string[] = []
        const handPose = oneHandCarryPose(hand, [hand === 'R' ? 0.18 : -0.18, 1.42, 0], yaw)
        for (const item of upright) {
          // a pegada que a sala usa: o item diz se fica de pé (`standsUpright`) e a mão o segura por isso
          const pose = itemPoseInHand(handPose, gripOfItem(item.size, hand, { upright: standsUpright(item) }))
          const up = rotateVector(pose.quaternion, [0, 1, 0])
          const tilt = Math.acos(Math.max(-1, Math.min(1, up[1])))
          if (tilt > MAX_TILT) wrong.push(`${item.id} (${((tilt * 180) / Math.PI).toFixed(0)}° do prumo)`)
        }
        expect(wrong, `${wrong.length} de ${upright.length} itens de pé carregados tortos na mão ${hand}:\n${wrong.join('\n')}`).toEqual([])
      })
    }
  }
})
