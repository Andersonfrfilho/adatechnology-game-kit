/**
 * Varredura do grupo A (docs/checklist-ajustes.md §0): a peça da outra mão é segurada pela mesma pegada que a mão de trabalho usa (`gripOfItem` →
 * `itemPoseInHand` do game-player), com o lado da mão. Percorre todo o catálogo de itens; a falha lista cada item segurado errado.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { gripOfItem, itemPoseInHand } from '@adatechnology/game-player'
import type { BodyHand } from '@adatechnology/game-player'

import { oneHandCarryPose } from '../../src/carry-poses'
import { createOffHand } from '../../src/held-items'

const SHOULDER: Record<BodyHand, readonly number[]> = { R: [0.18, 1.42, 0], L: [-0.18, 1.42, 0] }
const YAW = 0.4

const angleBetween = (a: readonly number[], b: readonly number[]): number => {
  const dot = Math.abs(a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]! + a[3]! * b[3]!)
  return 2 * Math.acos(Math.min(1, dot))
}

const heldPoseOf = (size: readonly [number, number, number], free: BodyHand): { position: number[]; quaternion: number[] } => {
  const root = new THREE.Object3D()
  const offHand = createOffHand({
    THREE,
    camera: new THREE.Object3D(),
    presenting: () => false,
    aimed: () => null,
    sizeOf: () => size,
    shoulder: (hand) => SHOULDER[hand],
    yaw: () => YAW,
    freeHand: () => free,
    gesture: (gesture) => {
      gesture.onAct?.()
      return true
    },
    hold: () => undefined,
    impulse: () => undefined,
    action: () => undefined,
  })
  const piece = { objectId: 'item', root, mass: 0.3, size }
  offHand.take(piece)
  offHand.follow()
  return { position: root.position.toArray(), quaternion: root.quaternion.toArray() }
}

describe('grupo A: a outra mão segura cada item pela pegada do item', () => {
  for (const hand of ['L', 'R'] as const) {
    it(`todo item na outra mão (${hand}) fica na pegada de gripOfItem`, () => {
      const wrong: string[] = []
      for (const item of GOODS_ITEMS) {
        const size = item.size as [number, number, number]
        const handPose = oneHandCarryPose(hand, SHOULDER[hand], YAW)
        const expected = itemPoseInHand(handPose, gripOfItem(size, hand))
        const got = heldPoseOf(size, hand)
        const off = Math.hypot(got.position[0]! - expected.position[0], got.position[1]! - expected.position[1], got.position[2]! - expected.position[2])
        const turn = angleBetween(got.quaternion, expected.quaternion)
        if (off > 0.002 || turn > 0.035) wrong.push(`${item.id} (${(off * 1000).toFixed(0)} mm, ${((turn * 180) / Math.PI).toFixed(0)}°)`)
      }
      expect(wrong, `${wrong.length} de ${GOODS_ITEMS.length} itens fora da pegada na mão ${hand}:\n${wrong.join('\n')}`).toEqual([])
    })
  }
})
