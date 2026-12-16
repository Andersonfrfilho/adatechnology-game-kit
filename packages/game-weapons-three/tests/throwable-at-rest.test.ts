import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// A throwable is carried as a bottle is (owner, 2026-12-11: "a garrafa no molotov estava deitada e a mão não segurava direito"): upright in the fist, its top (a neck and its rag,
// a fuze) up, the fingers round its body. Placed as an aimed gun it lay level ahead along the aim, the palm on top of it.

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const setupRoom = (camera: 'first' | 'third'): TestRoom => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.6, -11])
  return room
}

/** The way from the base to the top of the throwable in hand, in the world: the model's own x (`handModelOf` lays its top at +x). */
const baseToTop = (room: TestRoom, modelName: string): THREE.Vector3 => {
  const models: THREE.Object3D[] = []
  room.scene.traverse((node) => {
    if (node.name !== 'weapon-in-hand') return
    const model = node.getObjectByName(modelName)
    if (model && node.visible) models.push(model)
  })
  expect(models.length, `${modelName} is in a hand`).toBe(1)
  models[0]!.updateWorldMatrix(true, false)
  return new THREE.Vector3(1, 0, 0).applyQuaternion(models[0]!.getWorldQuaternion(new THREE.Quaternion()))
}

describe('a throwable at rest in the hand', () => {
  for (const camera of ['first', 'third'] as const) {
    for (const [weapon, model] of [['molotov', 'molotov'], ['frag_grenade', 'm67']] as const) {
      it(`${weapon} stands top up in the ${camera} person, not lying ahead along the aim`, () => {
        const room = setupRoom(camera)
        room.setTool(weapon)
        for (let frame = 0; frame < 90; frame++) room.update(1 / 60)
        const axis = baseToTop(room, model)
        // within 45° of up, as a tool carried at rest
        expect(axis.y, `${weapon} ${camera}: base to top ${axis.toArray().map((value) => value.toFixed(2)).join(', ')}`).toBeGreaterThan(Math.cos(Math.PI / 4))
      }, 60000)
    }
  }
})
