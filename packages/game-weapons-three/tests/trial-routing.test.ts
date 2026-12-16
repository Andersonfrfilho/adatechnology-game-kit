/**
 * Whose arms a tool's reach is tried on (`ModuleHost.trialReach(targets, who)`, specs/golpe-na-mira-design.md §2.5): `drawn` is the arms the player sees, the first-person arms'
 * own in the first person; `body` is always the body's, where a blow is decided so its hit is the same in both views.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { HandTargets, ModuleHost } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const gap = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)

describe('a reach is tried on the arms the player sees, or on the body', () => {
  for (const camera of ['first', 'third'] as const) {
    it(`${camera} person`, () => {
      const container = document.createElement('div')
      document.body.appendChild(container)
      const arms = createFirstPersonArms(THREE, { clips: FIRST_PERSON_CLIPS })
      const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms })
      rooms.push(room)
      let host: ModuleHost | null = null
      room.loadModule({ id: 'probe', name: 'Probe', group: 'Probe', items: () => [], attach: (lent) => ((host = lent), () => undefined) })
      const avatar = toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }), { strikeClips: ATTACK_CLIPS })
      room.setAvatar(avatar)
      room.setCameraMode(camera)
      room.look([0, 1.7, 5], [0, 1.7, -11])
      for (let frame = 0; frame < 10; frame++) room.update(1 / 60)
      // a hand far ahead, past both the view's arms and the body's: each stops it where its own arm ends
      const eye = room.camera.getWorldPosition(new THREE.Vector3())
      const turn = room.camera.getWorldQuaternion(new THREE.Quaternion())
      const at = new THREE.Vector3(0.25, -0.3, -1.2).applyQuaternion(turn).add(eye)
      const targets: HandTargets = { R: { position: [at.x, at.y, at.z], quaternion: [turn.x, turn.y, turn.z, turn.w] }, L: null }
      const drawn = host!.trialReach!(targets, 'drawn')!.R!
      const body = host!.trialReach!(targets, 'body')!.R!
      const fromBody = avatar.trialReach(targets, undefined)!.R
      expect(gap(body.position, fromBody.position), 'body: the avatar answers').toBeLessThan(0.05)
      if (camera === 'first') {
        expect(gap(drawn.position, arms.trial(targets, room.camera).R.position), 'drawn in the first person: the view\'s arms answer').toBeLessThan(1e-6)
        expect(gap(drawn.position, body.position), 'the view\'s arms are not the body\'s').toBeGreaterThan(0.01)
      } else expect(gap(drawn.position, body.position), 'drawn in the third person: the body').toBeLessThan(1e-6)
    })
  }
})
