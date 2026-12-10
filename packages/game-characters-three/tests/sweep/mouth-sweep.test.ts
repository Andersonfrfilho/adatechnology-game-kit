/**
 * Varredura da boca (owner, 2026-12-05): todo item que se come, bebe ou toma (comida, bebida, remédio) é levado, no quadro da mordida ou do gole, ao ponto da boca da
 * cabeça (`avatar.mouth()`), nunca à testa nem ao queixo, em primeira e terceira pessoa, nas duas mãos; a mão esquerda chega tão perto quanto a direita.
 * A falha lista cada item e a menor distância (caixa do item até a boca).
 */
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { describe, expect, it } from 'vitest'

import known from './mouth-sweep-known.json'
import { goods, basisOf, distanceToSegment, fingerSegments, frames, handGroupOf, itemOf, middleOf, nearestSurfacePoint, settle, setup } from '../support/hand-measure'
import type { Side } from '../support/hand-measure'

/** How close (m) the item's drawn surface comes to the mouth point at the bite or the sip. */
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

type Bite = { readonly end: number; readonly cover: number; readonly handFarther: boolean; readonly pointing: number; readonly elongated: boolean }

/** The first bite as `hand-bite-real-room.test.ts` measures it: the item's surface nearest the mouth, the fingers off the lips, the hand farther than the item, the item pointing at the mouth. */
const biteOf = (edible: Edible, side: Side, mode: 'first' | 'third'): Bite | null => {
  const use = { clip: edible.clip, consumes: true, effect: { id: 'consume_nutrition', satiety: edible.nutrition.satiety ?? 0, hydration: edible.nutrition.hydration ?? 0 } }
  const { room, avatar, body } = setup([itemOf(edible.id, { use })], side)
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
  // the first bite: each bite shrinks the food, and the fist comes nearer the lips as it is eaten
  const whole = room.spawned()[0]?.root.scale.x ?? 1
  const [width, , depth] = [...goods(edible.id).size].sort((a, b) => b - a)
  // a round or squat thing has no end to point with
  const elongated = (width ?? 0) > 1.6 * (depth ?? 1)
  let best: Bite = { end: Infinity, cover: 0, handFarther: false, pointing: -1, elongated }
  for (let i = 0; i < 90; i++) {
    frames(room, 1)
    const thing = room.spawned()[0]
    const reached = body.reached(side)
    if (!thing || !reached || thing.root.scale.x < whole) break
    const mouth = avatar.mouth()
    const end = nearestSurfacePoint(thing.root, mouth)!
    const distance = end.distanceTo(mouth)
    if (distance >= best.end) continue
    const grip = basisOf(reached).origin
    let cover = Infinity
    for (const finger of fingerSegments(handGroupOf(avatar, side))) cover = Math.min(cover, distanceToSegment(mouth, finger.a, finger.b) - finger.radius)
    best = { end: distance, cover, handFarther: grip.distanceTo(mouth) > distance, pointing: end.clone().sub(middleOf(thing.root)).normalize().dot(mouth.clone().sub(grip).normalize()), elongated }
  }
  room.dispose()
  return best.end === Infinity ? null : best
}

const flaws = (bite: Bite): string[] => [
  ...(bite.end > AT_THE_MOUTH ? [`ponta a ${(bite.end * 100).toFixed(1)} cm da boca`] : []),
  ...(bite.cover < 0 ? [`dedos sobre os lábios (${(bite.cover * 100).toFixed(1)} cm)`] : []),
  ...(!bite.handFarther ? ['a mão está entre a boca e o item'] : []),
  ...(bite.elongated && bite.pointing < 0.2 ? [`item não aponta para a boca (${bite.pointing.toFixed(2)})`] : []),
]

describe('varredura: tudo o que se come, bebe ou toma chega à boca', () => {
  for (const mode of ['first', 'third'] as const) {
    it(`${mode}: cada item chega à boca nas duas mãos, e a esquerda espelha a direita`, async () => {
      const wrong: string[] = []
      let measured = 0
      for (const edible of edibles) {
        const right = biteOf(edible, 'R', mode)
        await settle()
        const left = biteOf(edible, 'L', mode)
        await settle()
        if (right === null || left === null) continue
        measured++
        const found = [...flaws(right).map((flaw) => `direita: ${flaw}`), ...flaws(left).map((flaw) => `esquerda: ${flaw}`)]
        if (Math.abs(right.end - left.end) > MIRROR_TOLERANCE) found.push(`a esquerda não espelha a direita (${(right.end * 100).toFixed(1)} x ${(left.end * 100).toFixed(1)} cm)`)
        if (found.length > 0) wrong.push(`${edible.id} (${edible.clip}): ${found.join('; ')}`)
      }
      const unexpected = wrong.filter((line) => !(line.split(' ')[0]! in known))
      for (const line of wrong) console.log(`SWEEPBAD ${mode} ${line}`)
      console.log(`SWEEP mouth ${mode}: ${measured} medidos de ${edibles.length}, ${wrong.length} errados`)
      expect(unexpected, `${unexpected.length} itens novos fora da lista de conhecidos (${mode}):\n${unexpected.join('\n')}`).toEqual([])
    }, 1_800_000)
  }
})
