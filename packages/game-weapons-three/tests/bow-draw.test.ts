import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ARM_REACH, createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'
import type { HandTargets } from '@adatechnology/game-contracts'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// A bow drawn by holding the button (owner, 2026-12-08): the hand that draws hooks the string and pulls it back to the anchor under the eye, the string going with the hand; the
// other hand holds the bow out by its riser. A right-handed archer holds the bow in the left hand, a left-handed one in the right, in both cameras.

const BOW = 'bow_compound'
type Side = 'R' | 'L'
type Camera = 'first' | 'third'

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type Setup = { room: TestRoom; palm: (side: Side) => THREE.Vector3 | null; eye: () => THREE.Vector3; press: (down: boolean) => Promise<void> }

const setupRoom = (camera: Camera, dominant: Side): Setup => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  const renderer = stubRenderer()
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer, ui: false, arsenal, dominantHand: dominant, firstPersonArms: createFirstPersonArms(THREE, {}) })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.6, -11])
  // the palm of the body's hand (third person): the wrist plus the palm's reach along the hand group's -y
  const palm = (side: Side): THREE.Vector3 | null => {
    if (camera !== 'third') return null
    const arm = side === 'R' ? avatar.rig.arms[1]! : avatar.rig.arms[0]!
    const group = (arm.el as unknown as THREE.Object3D).getObjectByName(`hand_group_${side}`)
    if (!group) return null
    avatar.root.updateMatrixWorld(true)
    const turn = group.getWorldQuaternion(new THREE.Quaternion())
    const scale = (arm.g as unknown as THREE.Object3D).getWorldScale(new THREE.Vector3()).y
    return group.getWorldPosition(new THREE.Vector3()).addScaledVector(new THREE.Vector3(0, -1, 0).applyQuaternion(turn), ARM_REACH.palm * scale)
  }
  // the left button held on the view (no pointer lock in the test: the press counts as held after its hold delay)
  const press = async (down: boolean): Promise<void> => {
    if (down) {
      renderer.domElement.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }))
      await new Promise((resolve) => setTimeout(resolve, 300))
    } else window.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }))
  }
  // the eye the archer aims with: the camera's own in the first person, the middle of the body's head in the third
  const eye = (): THREE.Vector3 => {
    if (camera === 'first') return room.camera.getWorldPosition(new THREE.Vector3())
    avatar.root.updateMatrixWorld(true)
    return new THREE.Box3().setFromObject(avatar.rig.headG as unknown as THREE.Object3D).getCenter(new THREE.Vector3())
  }
  return { room, palm, eye, press }
}

const at = (pose: NonNullable<HandTargets['R']>): THREE.Vector3 => new THREE.Vector3(...pose.position)
/** Across the view (m, the camera's x: right positive). */
const across = (room: TestRoom, point: THREE.Vector3): number => {
  room.camera.updateMatrixWorld(true)
  return room.camera.worldToLocal(point.clone()).x
}

describe('a bow drawn by the hand that draws', () => {
  for (const camera of ['first', 'third'] as const) {
    for (const dominant of ['R', 'L'] as const) {
      const bowHand: Side = dominant === 'R' ? 'L' : 'R'
      it(`${camera} person, ${dominant === 'R' ? 'right' : 'left'}-handed: the bow in the ${bowHand === 'L' ? 'left' : 'right'} hand, the string pulled to the anchor by the other`, async () => {
        const { room, palm, eye, press } = setupRoom(camera, dominant)
        room.setTool(BOW)
        for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
        const rest = room.handState().targets!
        const riserAtRest = at(rest[bowHand]!)
        const stringAtRest = at(rest[dominant]!)
        // the bow hand is on the side of its own shoulder, the drawing hand's grip on the string
        expect(Math.sign(across(room, riserAtRest)), 'the bow is held on the side of the bow hand').toBe(bowHand === 'L' ? -1 : 1)
        await press(true)
        for (let frame = 0; frame < 90; frame++) room.update(1 / 60)
        const drawn = room.handState().targets!
        const riser = at(drawn[bowHand]!)
        const nock = at(drawn[dominant]!)
        // the string comes back with the hand: from about a hand's breadth off the riser to most of an arm's length
        expect(nock.distanceTo(riser) - stringAtRest.distanceTo(riserAtRest), 'the string goes back with the drawing hand').toBeGreaterThan(0.35)
        // to the anchor under the eye (the jaw), not left out ahead
        const toEye = nock.distanceTo(eye())
        expect(toEye, `the drawing hand comes to the anchor under the eye (${toEye.toFixed(2)} m from it)`).toBeLessThan(0.25)
        // and the drawn arms are where they are asked to be: the drawing palm on the string, the other on the riser
        for (const side of ['R', 'L'] as const) {
          const drawnPalm = palm(side)
          if (!drawnPalm) continue
          const target = at(drawn[side]!)
          expect(drawnPalm.distanceTo(target), `${side} palm on its grip (${drawnPalm.distanceTo(target).toFixed(3)} m off)`).toBeLessThan(0.03)
        }
        await press(false)
      }, 60000)
    }
  }
})
