import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'
import { HAND_FIST } from '@adatechnology/game-contracts'

import { createWeaponsTestModule, projectileModel, splitArrowModel } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** How far the drawn hips may still have to go down when the hand closes on the arrow, and how far its shaft may pass from the hollow of the fist then (metres). */
const SETTLED = 0.005

type Path = 'nock' | 'quiver'

/**
 * The page's path (`examples/test-room`, bugs-prints/flechas): the body as the page draws it (its joints easing after the pose, `cascade` on), a compound bow, a shot at the floor
 * 9 m ahead from 3 m back; `quiver` reloads the bow first (the arrow taken goes into the quiver), `nock` leaves it empty (the arrow goes onto the string).
 */
const bowOverArrow = (path: Path) => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const avatar = createPlayerAvatar(THREE, { phasesOfClip })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: createFirstPersonArms(THREE, {}), projectileModel: (quality) => projectileModel(THREE, quality), arrowPieces: (model, at, point) => splitArrowModel(THREE, model, at, point) })
  rooms.push(room)
  room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
  room.setAvatar(toRoomAvatar(avatar))
  room.setTool('bow_compound')
  for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
  room.look([0, 1.5, 3], [0, 0, -9])
  room.use()
  for (let frame = 0; frame < 240; frame++) room.update(1 / 60)
  if (path === 'quiver') {
    room.reload()
    for (let frame = 0; frame < 120; frame++) room.update(1 / 60)
  }
  const arrow = room.scene.children.find((child) => /^arrow:/.test(child.name))
  if (!arrow) throw new Error('the arrow did not come to lie anywhere')
  const lying = new THREE.Box3().setFromObject(arrow).getCenter(new THREE.Vector3())
  room.setCameraMode('first')
  room.look([lying.x + 0.1, 1.65, lying.z + 1.1], lying.toArray())
  for (let frame = 0; frame < 30; frame++) room.update(1 / 60)
  return { room, avatar, arrow }
}

/** How far the arrow's shaft passes from the hollow of the fist of a hand at `pose` (the frame of `HandPose`: the first-person hand's own, or the body's drawn hand). */
const offFist = (position: THREE.Vector3, quaternion: THREE.Quaternion, arrow: THREE.Object3D): number => {
  const hollow = new THREE.Vector3(HAND_FIST.along, -HAND_FIST.depth, 0).applyQuaternion(quaternion).add(position)
  const along = new THREE.Vector3(1, 0, 0).applyQuaternion(arrow.getWorldQuaternion(new THREE.Quaternion())).normalize()
  const origin = arrow.getWorldPosition(new THREE.Vector3())
  return origin.addScaledVector(along, hollow.clone().sub(origin).dot(along)).distanceTo(hollow)
}

/**
 * The hand closes on the arrow only once the body is down (owner, 2026-12-08, folha-pegar-first: the arrow beside the fist, the hand short of it): the body as drawn eases after the
 * squat it is told, and the hand that closed when the squat was told, the body still going down, took the arrow where the shoulder had not yet brought it. When the arrow leaves where
 * it lay, the drawn hips are within `SETTLED` of the lowest they go and the shaft runs through the fist, within `SETTLED` of its hollow; in both views, on both paths.
 */
describe('the hand takes the arrow once the body is down', () => {
  for (const camera of ['first', 'third'] as const) {
    for (const path of ['nock', 'quiver'] as const) {
      it(`${camera} person, into the ${path === 'nock' ? 'empty bow' : 'quiver'}`, () => {
        const { room, avatar, arrow } = bowOverArrow(path)
        const lying = arrow.position.clone()
        const hips = avatar.rig.fig as unknown as THREE.Object3D
        const hipAt = (): number => hips.getWorldPosition(new THREE.Vector3()).y
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))
        room.setCameraMode(camera)
        const hipY: number[] = []
        let taken = -1
        let off = Infinity
        for (let frame = 0; frame < 400 && arrow.parent === room.scene; frame++) {
          room.update(1 / 60)
          room.scene.updateMatrixWorld(true)
          hipY.push(hipAt())
          if (taken < 0 && arrow.position.distanceTo(lying) > 1e-4) {
            taken = frame
            // the arrow rigid in the fist from the frame the hand closed: its shaft off the hollow then is where the hand took it
            const fp = room.scene.getObjectByName('first-person-hand-R')
            const pose = avatar.reached('R')
            off =
              camera === 'first' && fp
                ? offFist(fp.getWorldPosition(new THREE.Vector3()), fp.getWorldQuaternion(new THREE.Quaternion()), arrow)
                : pose
                  ? offFist(new THREE.Vector3(...pose.position), new THREE.Quaternion(...pose.quaternion), arrow)
                  : Infinity
          }
        }
        expect(taken, 'the hand took the arrow').toBeGreaterThan(0)
        const lowest = Math.min(...hipY)
        expect(hipY[taken - 1]! - lowest, 'the drawn hips down when the hand closes').toBeLessThan(SETTLED)
        expect(off, 'the shaft in the fist').toBeLessThan(SETTLED)
      })
    }
  }
})
