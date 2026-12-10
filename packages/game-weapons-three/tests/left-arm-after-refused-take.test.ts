/**
 * Owner, 2026-12-07 (docs/checklist-ajustes.md): vz. 61 in the left hand beside the right one, reload, the left hand let go and the vz. 61 back in the right,
 * a honey jar taken, a second take refused (hands full) and the jar dropped. The left arm stayed stretched out to the table, longer than an arm. After the
 * drop the left hand comes back to the body: its target is never farther from the shoulder than an arm reaches, in first and third person. Since a click on another
 * thing with the hands full takes it with the working hand (test-room `take-while-holding.test.ts`), the second take bags the jar instead of refusing and dropping it;
 * the left arm still has to come back to the body.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom, TestRoomItem } from '@adatechnology/game-test-room'
import { createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, keyR, stubRenderer } from './support/reload-room'

const jar = (id: string): TestRoomItem => ({
  id,
  name: id,
  group: 'Goods',
  movable: true,
  build: (T) => new T.Mesh(new T.BoxGeometry(0.08, 0.1, 0.08)),
  spec: { name: id, parts: [{ id: 'body', material: 'glass', mass: 0.5, shape: { kind: 'box', size: [0.08, 0.1, 0.08] }, position: [0, 0.05, 0] }], joints: [] },
})

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const run = (room: TestRoom, seconds: number, each?: () => void): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    room.update(1 / 60)
    each?.()
  }
}

describe('a take refused with the hands full and the jar dropped leave the left arm at the body', () => {
  it.each(['first', 'third'] as const)('%s person: after the second take the left hand is within an arm of its shoulder', (view) => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [jar('honey'), jar('cracker')], renderer: stubRenderer(), ui: false, arsenal })
    rooms.push(room)
    room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
    const avatar = createPlayerAvatar(THREE, { cascade: false })
    room.setAvatar(toRoomAvatar(avatar))
    room.setCameraMode('first')
    room.look([0, 1.7, 0.5], [0, 1.7, -11])
    room.setTool('vz61')
    run(room, 0.8)
    expect(room.setOffTool('vz61')).toBe(true)
    run(room, 0.8)
    for (let shot = 0; shot < 4; shot++) {
      room.use()
      run(room, 0.15)
    }
    keyR()
    run(room, 6)
    room.setOffTool(null)
    run(room, 0.5)
    room.setTool('vz61')
    run(room, 1)
    room.spawn('honey', [0, 0, -0.55], 0)
    room.spawn('cracker', [0.3, 0, -0.55], 0)
    run(room, 0.5)
    room.look([0, 1.55, 0.5], [0, 0.05, -0.55])
    expect(room.grab(), 'the jar is taken').toBe(true)
    run(room, 3)
    room.look([0, 1.55, 0.5], [0.3, 0.05, -0.55])
    expect(room.grab(), 'the second take bags the jar and takes the cracker').toBe(true)
    const said = room.log.entries().filter((entry) => entry.channel !== 'check').map((entry) => entry.type)
    expect(said).toEqual(expect.arrayContaining(['pickup_bag']))
    // the cracker is reached down on the floor as the honey jar was: measured once that take is done, as the first one
    run(room, 3)
    room.setCameraMode(view)
    room.look([0, 1.7, 0.5], [0, 1.7, -11])
    const shoulder = avatar.shoulder?.('L') ?? null
    let farthest = 0
    run(room, 3, () => {
      const left = room.handState().targets?.L?.position
      if (!left || !shoulder) return
      const at = shoulder.getWorldPosition(new THREE.Vector3())
      farthest = Math.max(farthest, at.distanceTo(new THREE.Vector3(...left)))
    })
    // an arm: 0.32 m upper arm and 0.30 m forearm and the hand (the body's), well under 0.8 m from the shoulder
    expect(farthest).toBeLessThan(0.8)
  }, 240_000)
})
