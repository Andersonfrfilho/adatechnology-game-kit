import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'

import { createWeaponsTestModule } from '../src'
import { VIEWMODEL_NODE_NAME } from '../src/laser-raycast'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// A crossbow is cocked by hand in its reload: the right hand takes the string at the front and pulls it back to the latch, the string going with it, before it fetches the bolt. The
// string went back on its own at the end of the reload, with no hand on it.

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

describe('a crossbow is cocked by the hand that reloads it', () => {
  for (const camera of ['third', 'first'] as const) {
    it(`${camera} person: the string goes back to its latch with the right hand on it`, () => {
      const container = document.createElement('div')
      document.body.appendChild(container)
      const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: createFirstPersonArms(THREE, {}) })
      rooms.push(room)
      expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
      room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false })))
      room.setCameraMode(camera)
      room.look([0, 1.7, 5], [0, 1.7, -11])
      room.setTool('crossbow')
      for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
      room.use()
      for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
      const string = room.scene.getObjectByName(VIEWMODEL_NODE_NAME)!.getObjectByName('muzzle')!.parent!
      const fired = string.position.x
      room.reload()
      let pulledWithHand = 0
      let last = fired
      for (let frame = 0; frame < 60 * 8; frame++) {
        room.update(1 / 60)
        const x = string.position.x
        const right = room.handState().targets?.R
        if (right && x < last - 1e-4) {
          const nock = string.getWorldPosition(new THREE.Vector3())
          // the hand on the string while it moves back
          if (nock.distanceTo(new THREE.Vector3(...right.position)) < 0.04) pulledWithHand += last - x
        }
        last = x
      }
      const travel = fired - string.position.x
      expect(travel, 'the string is back at its latch after the reload').toBeGreaterThan(0.3)
      expect(pulledWithHand / travel, 'the hand pulled it there').toBeGreaterThan(0.8)
      expect(room.tool.ammo).toBe(1)
    }, 60000)
  }
})
