/**
 * Varredura da pegada (owner, 2026-12-05): todo item do catálogo que se segura é medido no corpo real e na sala real, nas duas mãos, na terceira pessoa:
 * os dedos tocam o sólido do item (folga de poucos milímetros). O que ainda falha fica em `hand-grip-known.json`, que só diminui: item novo que falha
 * reprova, e item da lista que passou a tocar tem de sair dela. A mão esquerda e a direita são medidas à parte e a lista é a união.
 * Medir só uma parte: `SWEEP_FROM=<n> SWEEP_LIMIT=30 vitest run tests/sweep/hand-grip-sweep.test.ts`.
 */
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { describe, expect, it } from 'vitest'

import known from './hand-grip-known.json'
import { distanceToSegment, fingerSegments, handGroupOf, holdingAny, settle, surfaceGapOf, verticesOf } from '../support/hand-measure'
import type { Side } from '../support/hand-measure'

/** How far (m) the nearest finger may stay from the thing's surface: the fingers curl onto it. */
const TOUCH_GAP = 0.015
const FROM = Number(process.env.SWEEP_FROM ?? 0)
const LIMIT = Number(process.env.SWEEP_LIMIT ?? Infinity)

const holdable = GOODS_ITEMS.filter((item) => (item.size as readonly number[]).every((side) => side > 0)).slice(FROM, FROM + LIMIT)

/** The smallest gap (m) between the fingers and the surface of the thing held, null when the room cannot take the thing up. */
const gapOf = (id: string, side: Side): number | null => {
  const held = holdingAny(id, side, 'third')
  if (!held) return null
  const fingers = fingerSegments(handGroupOf(held.avatar, side))
  // the corners alone are far from a finger closed on the middle of a long face (a cylinder's corners are at its ends): its surface is measured too
  let gap = surfaceGapOf(held.root, fingers)
  for (const point of verticesOf(held.root)) for (const finger of fingers) gap = Math.min(gap, distanceToSegment(point, finger.a, finger.b) - finger.radius)
  held.room.dispose()
  return gap
}

describe('varredura: todo item que se segura, nas duas mãos', () => {
  it('os dedos tocam o item; o que não toca está na lista que só diminui', async () => {
    const knownIds = new Set(known.ids)
    const fresh: string[] = []
    const fixed: string[] = []
    let measured = 0
    for (const def of holdable) {
      const gaps: Array<number | null> = []
      for (const side of ['R', 'L'] as const) {
        gaps.push(gapOf(def.id, side))
        await settle()
      }
      if (gaps.some((gap) => gap === null)) continue
      measured++
      const worst = Math.max(...(gaps as number[]))
      const fails = worst > TOUCH_GAP
      if (fails && !knownIds.has(def.id)) fresh.push(`${def.id}: folga ${(worst * 1000).toFixed(0)} mm`)
      if (!fails && knownIds.has(def.id)) fixed.push(def.id)
      if (fails) console.log(`SWEEPBAD ${def.id} ${(worst * 1000).toFixed(0)}`)
    }
    console.log(`SWEEP grip: ${measured} medidos, ${fresh.length} novos, ${fixed.length} já tocam`)
    expect(fresh, `itens novos fora da pegada (os dedos não tocam):\n${fresh.join('\n')}`).toEqual([])
    expect(fixed, `itens da lista que já tocam: tire de hand-grip-known.json:\n${fixed.join('\n')}`).toEqual([])
  }, 1_800_000)
})
