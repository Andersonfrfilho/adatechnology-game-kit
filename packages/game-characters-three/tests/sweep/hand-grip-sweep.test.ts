/**
 * Varredura da pegada (owner, 2026-12-05): todo item do catálogo que se segura é medido no corpo real e na sala real, nas duas mãos, na terceira pessoa:
 * os dedos tocam o sólido do item (folga de poucos milímetros). O que ainda falha fica em `hand-grip-known.json`, que só diminui: item novo que falha
 * reprova, e item da lista que passou a tocar tem de sair dela. A mão esquerda e a direita são medidas à parte e a lista é a união.
 * Medir só uma parte: `SWEEP_FROM=<n> SWEEP_LIMIT=30 vitest run tests/sweep/hand-grip-sweep.test.ts`.
 * Quanto roda: o push (CI) roda 1 de cada 16 itens mais os da lista conhecida; a rodada diária (`tools/gpu/nightly-gpu.mjs`, `CHARACTERS_FULL_SWEEP=1`) roda o catálogo inteiro, com as mesmas asserções (tests/helpers/full-sweep.ts).
 */
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { afterAll, describe, expect, it } from 'vitest'

import known from './hand-grip-known.json'
import { itemsSwept } from '../helpers/full-sweep'
import { distanceToSegment, fingerSegments, handGroupOf, holdingAny, settle, surfaceGapOf, verticesOf } from '../support/hand-measure'
import type { Side } from '../support/hand-measure'

/** How far (m) the nearest finger may stay from the thing's surface: the fingers curl onto it. */
const TOUCH_GAP = 0.015
const FROM = Number(process.env.SWEEP_FROM ?? 0)
const LIMIT = Number(process.env.SWEEP_LIMIT ?? Infinity)

const holdable = itemsSwept(GOODS_ITEMS.filter((item) => (item.size as readonly number[]).every((side) => side > 0)).slice(FROM, FROM + LIMIT), new Set(known.ids))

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
  const knownIds = new Set(known.ids)
  let measured = 0
  let fresh = 0
  let fixed = 0
  afterAll(() => console.log(`SWEEP grip: ${measured} medidos, ${fresh} novos, ${fixed} já tocam`))
  // um caso por item (a varredura inteira num caso só segurava o worker além dos 60 s do RPC do vitest)
  it.each(holdable.map((def) => def.id))('os dedos tocam %s; o que não toca está na lista que só diminui', async (id) => {
    const gaps: Array<number | null> = []
    for (const side of ['R', 'L'] as const) {
      gaps.push(gapOf(id, side))
      await settle()
    }
    if (gaps.some((gap) => gap === null)) return
    measured++
    const worst = Math.max(...(gaps as number[]))
    const fails = worst > TOUCH_GAP
    if (fails) console.log(`SWEEPBAD ${id} ${(worst * 1000).toFixed(0)}`)
    if (knownIds.has(id)) {
      if (!fails) fixed++
      expect(fails, `${id} da lista já toca: tire de hand-grip-known.json`).toBe(true)
      return
    }
    if (fails) fresh++
    expect(fails, `${id} novo fora da pegada (os dedos não tocam): folga ${(worst * 1000).toFixed(0)} mm`).toBe(false)
  }, 600_000)
})
