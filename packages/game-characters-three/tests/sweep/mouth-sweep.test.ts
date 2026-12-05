/**
 * Varredura da boca (owner, 2026-12-05): todo item que se come, bebe ou toma (comida, bebida, remédio) é levado, no quadro da mordida ou do gole, ao ponto da boca da
 * cabeça (`avatar.mouth()`), nunca à testa nem ao queixo, em primeira e terceira pessoa, nas duas mãos; a mão esquerda chega tão perto quanto a direita.
 * A falha lista cada item e a menor distância (caixa do item até a boca).
 */
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { frames, itemOf, setup } from '../support/hand-measure'
import type { Side } from '../support/hand-measure'

/** How close (m) the item's box comes to the mouth point at the bite or the sip. */
const AT_THE_MOUTH = 0.04
/** How much nearer one hand may come than the other (m). */
const MIRROR_TOLERANCE = 0.03
const FROM = Number(process.env.SWEEP_FROM ?? 0)
const LIMIT = Number(process.env.SWEEP_LIMIT ?? Infinity)

type Edible = { readonly id: string; readonly clip: 'eat_food' | 'drink'; readonly nutrition: { readonly satiety?: number; readonly hydration?: number } }
const edibles: Edible[] = GOODS_ITEMS.flatMap((item): Edible[] => {
  const nutrition = (item as { readonly nutrition?: Edible['nutrition'] }).nutrition
  const isDrinkable = (item as { readonly fluid?: unknown }).fluid !== undefined && nutrition !== undefined
  if (isDrinkable) return [{ id: item.id, clip: 'drink' as const, nutrition }]
  return nutrition ? [{ id: item.id, clip: 'eat_food' as const, nutrition }] : []
}).slice(FROM, FROM + LIMIT)

const nearestMouth = (edible: Edible, side: Side, mode: 'first' | 'third'): number | null => {
  const use = { clip: edible.clip, consumes: true, effect: { id: 'consume_nutrition', satiety: edible.nutrition.satiety ?? 0, hydration: edible.nutrition.hydration ?? 0 } }
  const { room, avatar } = setup([itemOf(edible.id, { use })], side)
  room.setCameraMode('first')
  frames(room, 20)
  room.look([0, 1.55, 0.5], [0, 1.55, -5])
  room.spawn(edible.id, [0, 0, -0.5], 0)
  frames(room, 30)
  room.look([0, 1.55, 0.5], [0, 0.1, -0.5])
  if (!room.grab()) {
    room.dispose()
    return null
  }
  frames(room, 150)
  room.setCameraMode(mode)
  frames(room, 5)
  room.look([0, 1.55, 0.5], [0, 1.55, -5])
  frames(room, 10)
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }))
  let nearest = Infinity
  for (let i = 0; i < 90; i++) {
    frames(room, 1)
    const thing = room.spawned()[0]
    if (!thing) break
    nearest = Math.min(nearest, new THREE.Box3().setFromObject(thing.root).distanceToPoint(avatar.mouth()))
  }
  room.dispose()
  return nearest
}

describe('varredura: tudo o que se come, bebe ou toma chega à boca', () => {
  for (const mode of ['first', 'third'] as const) {
    it(`${mode}: cada item chega à boca nas duas mãos, e a esquerda espelha a direita`, () => {
      const wrong: string[] = []
      let measured = 0
      for (const edible of edibles) {
        const right = nearestMouth(edible, 'R', mode)
        const left = nearestMouth(edible, 'L', mode)
        if (right === null || left === null) continue
        measured++
        if (right > AT_THE_MOUTH || left > AT_THE_MOUTH) wrong.push(`${edible.id} (${edible.clip}): direita ${(right * 100).toFixed(1)} cm, esquerda ${(left * 100).toFixed(1)} cm`)
        else if (Math.abs(right - left) > MIRROR_TOLERANCE) wrong.push(`${edible.id}: a esquerda não espelha a direita (${(right * 100).toFixed(1)} x ${(left * 100).toFixed(1)} cm)`)
      }
      for (const line of wrong) console.log(`SWEEPBAD ${mode} ${line}`)
      console.log(`SWEEP mouth ${mode}: ${measured} medidos de ${edibles.length}, ${wrong.length} errados`)
      expect(wrong, `${wrong.length} de ${measured} itens não chegam à boca (${mode}):\n${wrong.join('\n')}`).toEqual([])
    }, 1_800_000)
  }
})
