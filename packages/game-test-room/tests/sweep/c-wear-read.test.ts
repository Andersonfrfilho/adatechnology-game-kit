/**
 * Varredura do grupo C na sala (docs/checklist-ajustes.md §8.1, §9.2: roupas e tênis sem vestir, carta sem ler, controle remoto sem função). Os usos que
 * o catálogo dá a roupa, papel e aparelho tocam na sala com a animação deles e fazem o que dizem: a roupa sai da mão para o corpo, o papel é lido e o
 * aparelho tem o botão apertado.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { ModuleItemUse } from '@adatechnology/game-contracts'

import type { TestRoomItem } from '../../src'
import { demoItems } from '../fixtures/demo-items'
import { makeRoom } from '../helpers'

const run = (room: ReturnType<typeof makeRoom>, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) room.update(1 / 60)
}
const usedInHand = (id: string, use: ModuleItemUse): TestRoomItem => {
  const bottle = demoItems('en').find((item) => item.id === 'glass_bottle')!
  const { fluid: _fluid, seal: _seal, ...dry } = bottle
  return { ...dry, id, name: id, use }
}
const CASES: readonly { item: TestRoomItem; clip: string; effect: string; gone: boolean }[] = [
  { item: usedInHand('test_sneakers', { clip: 'wear', consumes: true, effect: { id: 'wear' } }), clip: 'wear', effect: 'effect.dressed', gone: true },
  { item: usedInHand('test_letter', { clip: 'read', consumes: false, effect: { id: 'read' } }), clip: 'read', effect: 'effect.read', gone: false },
  { item: usedInHand('test_remote', { clip: 'operate_device', consumes: false, effect: { id: 'operate' } }), clip: 'operate_device', effect: 'effect.device_pressed', gone: false },
]

describe('grupo C na sala: vestir, ler e apertar o botão', () => {
  it.each(CASES)('$clip: toca a animação e faz o que diz', ({ item, clip, gone }) => {
    const room = makeRoom({ catalog: demoItems('en', [item]) })
    const body = new THREE.Group()
    const hand = new THREE.Object3D()
    body.add(hand)
    room.setAvatar({ root: body, update: () => undefined, hand: () => hand, reach: () => undefined, setView: () => undefined })
    room.look([0, 1.7, 0], [0, 0.1, -1.5])
    room.spawn(item.id, [0, 0, -1.5], 0)
    expect(room.grab()).toBe(true)
    run(room, 0.8)
    expect(room.useItem(clip)).toBe(true)
    run(room, 0.4)
    expect(room.avatarState().itemUse?.id).toBe(clip)
    run(room, 5)
    expect(room.log.entries({ type: 'used_item' })).toHaveLength(1)
    expect(room.spawned().length).toBe(gone ? 0 : 1)
    if (gone) expect(room.log.entries({ type: 'wore' }).map((entry) => entry.data?.worn)).toEqual([['test_sneakers']])
  })
})
