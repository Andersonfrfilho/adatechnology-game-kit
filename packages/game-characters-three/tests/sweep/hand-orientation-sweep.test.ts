/**
 * Varredura da orientação na mão: todo item do catálogo que se segura fica na mão como a pegada pedida (`gripOfItem`) manda, nas duas mãos dominantes, na terceira pessoa:
 * a rotação do item em relação à mão alcançada é a da pegada (erro ≤ 5°), a palma olha para o item, e um item longo (duas mãos) tem as duas mãos no mesmo cabo (o eixo do cabo passa pelo punho de trabalho: a caixa do item não é o cabo de uma pá ou de um taco).
 * Medir só uma parte: `SWEEP_IDS=shovel,hoe`, ou `SWEEP_FROM=<n> SWEEP_LIMIT=30 vitest run tests/sweep/hand-orientation-sweep.test.ts`.
 * Quanto roda: o push (CI) roda 1 de cada 16 itens mais os da lista conhecida; a rodada diária (`tools/gpu/nightly-gpu.mjs`, `CHARACTERS_FULL_SWEEP=1`) roda o catálogo inteiro, com as mesmas asserções (tests/helpers/full-sweep.ts).
 */
import { HAND_FIST } from '@adatechnology/game-contracts'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { itemsSwept } from '../helpers/full-sweep'
import { basisOf, holdingAny, middleOf, settle } from '../support/hand-measure'
import type { Side } from '../support/hand-measure'

const MAX_ERROR_DEGREES = 5
/** How far (m) the support hand's fist may stay from the line of the bar through the working fist, along the thing's long side. */
const MAX_OFF_AXIS = 0.08
const FROM = Number(process.env.SWEEP_FROM ?? 0)
const LIMIT = Number(process.env.SWEEP_LIMIT ?? Infinity)

const ONLY = process.env.SWEEP_IDS?.split(',')
const holdable = itemsSwept(GOODS_ITEMS.filter((item) => !ONLY || ONLY.includes(item.id)).filter((item) => (item.size as readonly number[]).every((side) => side > 0)).slice(FROM, FROM + LIMIT), new Set())

const quaternionOf = (pose: readonly number[]): THREE.Quaternion => new THREE.Quaternion(pose[0], pose[1], pose[2], pose[3])

/** The middle of the closed fist (m, world): ahead of the wrist along the fingers, under the back of the hand. */
const fistOf = (pose: ReturnType<typeof basisOf>): THREE.Vector3 => pose.origin.clone().addScaledVector(pose.x, HAND_FIST.along).addScaledVector(pose.y, -HAND_FIST.depth)

const distanceToAxis = (point: THREE.Vector3, origin: THREE.Vector3, direction: THREE.Vector3): number => point.clone().sub(origin).cross(direction).length()

const problemsOf = (id: string, size: readonly number[], side: Side): string[] => {
  const held = holdingAny(id, side, 'third')
  if (!held) return []
  const problems: string[] = []
  const grip = held.room.heldGrip()
  const reached = held.body.reached(side)
  if (grip && reached) {
    const actual = quaternionOf(reached.quaternion).invert().multiply(held.root.quaternion.clone())
    const error = (actual.angleTo(quaternionOf(grip.quaternion)) * 180) / Math.PI
    if (error > MAX_ERROR_DEGREES) problems.push(`${id} ${side}: ${error.toFixed(0)}° fora da pegada pedida`)
    const hand = basisOf(reached)
    const toItem = middleOf(held.root).sub(hand.origin)
    if (toItem.dot(hand.y) > 0) problems.push(`${id} ${side}: a palma não olha para o item`)
    const other = held.body.reached(side === 'R' ? 'L' : 'R')
    const longest = [0, 1, 2].reduce((best, axis) => ((size[axis] ?? 0) > (size[best] ?? 0) ? axis : best), 0)
    const direction = new THREE.Vector3().setFromMatrixColumn(held.root.matrixWorld, longest).normalize()
    if (other && Math.max(...size) > 0.7 && basisOf(other).origin.distanceTo(hand.origin) > 0.1) {
      const off = distanceToAxis(fistOf(basisOf(other)), fistOf(hand), direction)
      if (off > MAX_OFF_AXIS) problems.push(`${id} ${side}: a mão de apoio está a ${(off * 100).toFixed(0)} cm do eixo do cabo`)
    }
  }
  held.room.dispose()
  return problems
}

describe('varredura: a orientação do item na mão é a da pegada pedida', () => {
  // um caso por item (a varredura inteira num caso só segurava o worker além dos 60 s do RPC do vitest)
  it.each(holdable.map((def) => [def.id, def.size as readonly number[]] as const))('%s seguro numa mão fica como o gripOfItem manda, nas duas mãos dominantes', async (id, size) => {
    const problems: string[] = []
    for (const side of ['R', 'L'] as const) {
      problems.push(...problemsOf(id, size, side))
      await settle()
    }
    expect(problems, problems.join('\n')).toEqual([])
  }, 600_000)
})
