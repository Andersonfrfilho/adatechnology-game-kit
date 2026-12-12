/**
 * Casinha do cachorro destruída (docs/checklist-ajustes.md §5: "telhado e paredes ficam em pé sobre partes já destruídas em vez de cair"; regra §12), na sala: depois de uma
 * granada ou de um C4 na frente dela, nada do que sobra desenhado fica no ar. A causa (uma peça que juntava partes que não se tocam) é guardada no catálogo inteiro por
 * `game-interactables-household/tests/sweep/d-piece-holds-no-air.test.ts`.
 */
import { describe, expect, it } from 'vitest'

import { householdRoom, runFor } from '../support/household-room'

type Box = readonly number[]

/** Folga de toque (m) entre o que é desenhado, e quanto acima do chão ainda conta como apoiado nele. */
const TOUCH = 0.025
const ON_GROUND = 0.04

const gap = (a: Box, b: Box): number => Math.max(0, a[0]! - b[3]!, b[0]! - a[3]!, a[1]! - b[4]!, b[1]! - a[4]!, a[2]! - b[5]!, b[2]! - a[5]!)

/** The boxes that reach the ground through touching boxes, taken out; what is left is drawn in the air. */
const inTheAir = (boxes: readonly Box[]): Box[] => {
  const held = boxes.filter((box) => box[1]! < ON_GROUND)
  let left = boxes.filter((box) => !held.includes(box))
  for (let k = 0; k < held.length; k++) {
    const next = left.filter((box) => gap(box, held[k]!) <= TOUCH)
    held.push(...next)
    left = left.filter((box) => !next.includes(box))
  }
  return left
}

describe('a casinha do cachorro destruída não deixa nada no ar', () => {
  it.each([
    ['m67', 0.6],
    ['c4', 0.5],
  ] as const)('%s a %s m da frente', async (explosive, ahead) => {
    const { room } = await householdRoom()
    const piece = room.spawn('dog_house', [0, 0, -8], 0)
    runFor(room, 0.3)
    const { x, z } = piece.root.position
    expect(room.blastAt(explosive, [x, 0.2, z + ahead])).toBe(true)
    runFor(room, 10)
    const boxes = room.world.ids().flatMap((id) => {
      // uma peça ainda caindo não está parada no ar
      if (room.renderer.piece(id)?.sleeping === false) return []
      return (room.world.state(id)?.parts ?? []).flatMap((part) => room.renderer.shownBoxes(id, part.id))
    })
    expect(inTheAir(boxes)).toEqual([])
  }, 60_000)
})
