import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// A tool carried in one fist at rest is held as the body carries it (`REST_HOLD.one`): the knuckles ahead along the forearm, the back of the hand out of the body's side, the
// thumb up, a left hand the mirror of a right one. In the first person a tool with no edge (a hammer, a molotov) kept the hold of the ready aim turned up: the knuckles to the
// side and the back of the hand to the eye, so the forearm stood between the eye and what the hand held (owner, 2026-12-11), and the left hand was turned half round.

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const setupRoom = (camera: 'first' | 'third', dominantHand: 'R' | 'L'): TestRoom => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.7, -11])
  return room
}

describe('a tool carried in one hand at rest', () => {
  for (const camera of ['first', 'third'] as const) {
    for (const hand of ['R', 'L'] as const) {
      for (const weapon of ['hammer', 'molotov', 'hatchet'] as const) {
        it(`${weapon} in the ${hand === 'R' ? 'right' : 'left'} hand, ${camera} person: knuckles ahead, the back of the hand out of the body's side`, () => {
          const room = setupRoom(camera, hand)
          room.setTool(weapon)
          for (let frame = 0; frame < 90; frame++) room.update(1 / 60)
          const target = room.handState().targets?.[hand]
          expect(target, `${weapon}: the ${hand} hand holds it`).toBeTruthy()
          if (!target) return
          const turn = new THREE.Quaternion(...target.quaternion)
          const knuckles = new THREE.Vector3(1, 0, 0).applyQuaternion(turn)
          const back = new THREE.Vector3(0, 1, 0).applyQuaternion(turn)
          const said = `${weapon} ${hand} ${camera}: knuckles ${knuckles.toArray().map((value) => value.toFixed(2))}, back ${back.toArray().map((value) => value.toFixed(2))}`
          // the view looks down -z, the body's right is +x
          expect(-knuckles.z, said).toBeGreaterThan(Math.cos(Math.PI / 4))
          expect(back.x * (hand === 'R' ? 1 : -1), said).toBeGreaterThan(Math.cos(Math.PI / 3))
        }, 60000)
      }
    }
  }
})
