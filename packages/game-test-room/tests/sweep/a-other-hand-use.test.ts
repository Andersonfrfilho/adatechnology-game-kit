/**
 * Varredura do grupo A na sala (docs/checklist-ajustes.md §9.2: não há botões para usar o item da outra mão; queijo sem animação de comer; destro e
 * canhoto). Com uma coisa em cada mão, Alt+F usa a da outra mão, com a mão dela; um jogador canhoto pega com a esquerda e usa com o espelho da
 * animação do destro.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { ModuleItemUse } from '@adatechnology/game-contracts'

import type { RoomAvatar, TestRoomItem } from '../../src'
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
const CHEESE = usedInHand('test_cheese', { clip: 'eat_food', consumes: true, effect: { id: 'consume_nutrition', satiety: 8, hydration: 0 } })

const bodyWithArms = (): RoomAvatar => {
  const root = new THREE.Group()
  const shoulders = { R: new THREE.Object3D(), L: new THREE.Object3D() }
  shoulders.R.position.set(0.2, 1.45, 0)
  shoulders.L.position.set(-0.2, 1.45, 0)
  root.add(shoulders.R, shoulders.L)
  return { root, update: () => undefined, hand: (side = 'R') => shoulders[side === 'L' ? 'L' : 'R'], shoulder: (side) => shoulders[side] }
}
/** A body whose arm that eats comes up to the mouth (y 1.5) the way the real one's pose does: the arm the room names (`itemUse.hand`), and the right one when it names none. */
const bodyThatRaisesTheNamedArm = (): RoomAvatar => {
  const body = bodyWithArms()
  const sockets = { R: body.hand!('R'), L: body.hand!('L') }
  return {
    ...body,
    update: (_dt, state) => {
      const raised = state.itemUse ? (state.itemUse.hand === 'L' ? 'L' : 'R') : null
      for (const side of ['R', 'L'] as const) sockets[side].position.set(side === 'R' ? 0.2 : -0.2, side === raised ? 1.5 : 0.8, -0.2)
    },
  }
}
const press = (code: string, extra: KeyboardEventInit = {}): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code, ...extra }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code, ...extra }))
}

describe('grupo A na sala: a outra mão usa o que segura, e o canhoto joga espelhado', () => {
  it('Alt+F come o queijo da mão esquerda, com a mão esquerda, e o copo fica na direita', () => {
    const room = makeRoom({ catalog: demoItems('en', [CHEESE]), scenery: { table: null, shelf: null } })
    room.setAvatar(bodyThatRaisesTheNamedArm())
    const cup = room.spawn('coffee_cup', [0.25, 0, -0.9], 0)
    const cheese = room.spawn('test_cheese', [-0.25, 0, -0.9], 0)
    run(room, 0.5)
    room.look([0.25, 1.0, 0], [0.25, 0.05, -0.9])
    expect(room.grab()).toBe(true)
    // the body squats for each one on the floor and stands back up (owner, 2026-12-08)
    run(room, 3)
    room.look([-0.25, 1.0, 0], [-0.25, 0.05, -0.9])
    expect(room.grab()).toBe(true)
    run(room, 3)
    expect(room.log.entries({ type: 'grab' }).map((entry) => entry.objectId)).toEqual([cup.objectId, cheese.objectId])
    press('KeyF', { altKey: true })
    const used = room.log.entries({ type: 'use_item' })
    expect(used.map((entry) => [entry.objectId, entry.data?.use])).toEqual([[cheese.objectId, 'eat_food']])
    run(room, 0.5)
    // the bite goes to the mouth from the left: the use plays the mirror image of the right hand's
    expect(room.avatarState().itemUse?.position[0] ?? 0).toBeLessThanOrEqual(0.01)
    // the avatar is told which arm eats: the left one, with the right hand's cup left alone
    expect(room.avatarState().itemUse?.hand).toBe('L')
    run(room, 4)
    expect(room.log.entries({ type: 'used_item' }).map((entry) => entry.objectId)).toEqual([cheese.objectId])
    expect(room.spawned().map((so) => so.objectId)).toEqual([cup.objectId])
  })

  it('o canhoto pega com a mão esquerda e come com o espelho da animação', () => {
    const room = makeRoom({ catalog: demoItems('en', [CHEESE]), scenery: { table: null, shelf: null }, dominantHand: 'L' })
    room.setAvatar(bodyThatRaisesTheNamedArm())
    room.spawn('test_cheese', [0, 0, -0.9], 0)
    run(room, 0.5)
    room.look([0, 1.0, 0], [0, 0.05, -0.9])
    expect(room.grab()).toBe(true)
    run(room, 2)
    press('KeyF')
    run(room, 0.3)
    const start = room.avatarState().itemUse
    expect(start?.id).toBe('eat_food')
    expect(start?.hand).toBe('L')
    const at = room.spawned()[0]!.root.getWorldPosition(new THREE.Vector3())
    expect(at.y).toBeGreaterThan(1.3)
    // eat_food starts at x = +0.22 for the right hand: the left hand starts at -0.22
    expect(start?.position[0] ?? 0).toBeLessThan(0)
  })
})
