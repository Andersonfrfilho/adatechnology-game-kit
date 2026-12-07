/**
 * Owner, 2026-12-07 (docs/checklist-ajustes.md): a gun in one hand and a cracker in the other, F eats the cracker and the hand on the gun vanished (the gun
 * floated alone in first person). While the free hand uses its thing, the hand on the tool the module lends keeps it, in first and third person.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { HandTargets, ModuleItemUse } from '@adatechnology/game-contracts'

import type { TestRoomItem } from '../src'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'

const run = (room: ReturnType<typeof makeRoom>, seconds: number, each?: () => void): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    room.update(1 / 60)
    each?.()
  }
}
const edible = (id: string, use: ModuleItemUse): TestRoomItem => {
  const bottle = demoItems('en').find((item) => item.id === 'glass_bottle')!
  const { fluid: _fluid, seal: _seal, ...dry } = bottle
  return { ...dry, id, name: id, use }
}
const CRACKER = edible('test_cracker', { clip: 'eat_food', consumes: true, effect: { id: 'consume_nutrition', satiety: 8, hydration: 0 } })

describe('a use of the hand that is free leaves the other hand on its weapon', () => {
  it.each(['first', 'third'] as const)('%s person: F eats with the free hand and the hand on the gun stays on it the whole bite', (mode) => {
    const room = makeRoom({ catalog: demoItems('en', [CRACKER]), scenery: { table: null, shelf: null } })
    const shoulders = { R: new THREE.Object3D(), L: new THREE.Object3D() }
    const reached: Array<HandTargets | null> = []
    room.setAvatar({ root: new THREE.Group(), update: () => undefined, reach: (targets) => void reached.push(targets), shoulder: (side: 'R' | 'L') => shoulders[side] })
    room.setTool('glock_17')
    const gun: HandTargets = { R: { position: [0.2, 1.3, -0.4], quaternion: [0, 0, 0, 1] }, grip: 1 }
    room.loadModule({ id: 'gun', name: 'Gun', group: 'Test', items: () => [], attach: (lent) => lent.setHandTargets?.(() => gun) ?? (() => undefined) })
    room.spawn('test_cracker', [-0.2, 0, -0.9], 0)
    run(room, 0.5)
    room.look([-0.2, 1.0, 0], [-0.2, 0.05, -0.9])
    expect(room.grab()).toBe(true)
    run(room, 2.5)
    room.setCameraMode(mode)
    run(room, 0.2)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }))
    expect(room.log.entries({ type: 'use_item' }).map((entry) => entry.data?.use)).toEqual(['eat_food'])
    const during: Array<HandTargets | null> = []
    run(room, 1.2, () => void during.push(room.handState().targets))
    expect(room.avatarState().itemUse?.hand ?? 'L').toBe('L')
    const lost = during.filter((targets) => targets?.R?.position.join() !== gun.R!.position.join())
    expect(lost.length).toBe(0)
    // the eating hand is posed by the use, and the body is given both hands
    expect(during.every((targets) => targets?.L)).toBe(true)
    expect(reached.slice(-30).every((targets) => targets?.R && targets.L)).toBe(true)
    room.dispose()
  })
})
