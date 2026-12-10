/**
 * A tool carried at rest in two hands, in the third person, has its working arm drawn in (owner, 2026-12-08, armas-brancas-pegada/repouso-lado.jpg: both arms reached forward nearly
 * straight and leaned the same way): the working elbow bent and tucked by the ribs, its hand close to the body on the upper part of the haft, the support arm lower and farther out
 * on its base. Left-handed, the mirror image.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { ARM_REACH, createPlayerAvatar, elbowFlexionOf, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_GRIPS } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

/** The working elbow bends at least this much, degrees (a straight arm is 0). */
const ELBOW_BENT = 70
const DEGREES = 180 / Math.PI

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** Every tool held in two hands, by the player's choice or always, with the sides of one arm (`R` the avatar's right arm). */
const twoHanded = Object.entries(MELEE_GRIPS).filter(([, grip]) => grip.hands !== 'one').map(([id]) => id)

describe('a tool carried at rest in two hands, third person: the working arm drawn in', () => {
  for (const hand of ['R', 'L'] as const) {
    for (const id of twoHanded) {
      it(`${hand === 'R' ? 'right' : 'left'}-handed, ${id}`, () => {
        const container = document.createElement('div')
        document.body.appendChild(container)
        const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
        const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, dominantHand: hand })
        rooms.push(room)
        expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
        room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
        room.setCameraMode('third')
        room.look([0, 1.7, 5], [0, 1.7, -11])
        room.setTool(id)
        expect(room.tool.setHands(2)).toBe(2)
        for (let frame = 0; frame < 90; frame++) room.update(1 / 60)
        avatar.root.updateMatrixWorld(true)
        const arm = (side: 'R' | 'L'): { shoulder: THREE.Vector3; elbow: THREE.Vector3; wrist: THREE.Vector3; palm: THREE.Vector3 } => {
          const bones = side === 'R' ? avatar.rig.arms[1]! : avatar.rig.arms[0]!
          const upper = bones.g as unknown as THREE.Object3D
          const elbow = bones.el as unknown as THREE.Object3D
          const group = elbow.getObjectByName(`hand_group_${side}`)!
          const wrist = group.getWorldPosition(new THREE.Vector3())
          const scale = upper.getWorldScale(new THREE.Vector3()).y
          const palm = wrist.clone().addScaledVector(new THREE.Vector3(0, -1, 0).applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion())), ARM_REACH.palm * scale)
          return { shoulder: upper.getWorldPosition(new THREE.Vector3()), elbow: elbow.getWorldPosition(new THREE.Vector3()), wrist, palm }
        }
        const working = arm(hand)
        const support = arm(hand === 'R' ? 'L' : 'R')
        const flexion = elbowFlexionOf(working.shoulder, working.elbow, working.wrist) * DEGREES
        // how far ahead of the shoulders a hand is: the body looks down -z
        const middle = working.shoulder.clone().add(support.shoulder).multiplyScalar(0.5)
        const fromBody = (point: THREE.Vector3): number => middle.z - point.z
        if (process.env.REST_ARM_REPORT) console.log(`RESTARM ${hand} ${id} elbow ${flexion.toFixed(0)} working ${fromBody(working.palm).toFixed(3)} support ${fromBody(support.palm).toFixed(3)} heights ${working.palm.y.toFixed(2)} ${support.palm.y.toFixed(2)}`)
        expect(flexion, `${id}: the working elbow bends ${flexion.toFixed(0)} degrees`).toBeGreaterThanOrEqual(ELBOW_BENT)
        expect(fromBody(working.palm), `${id}: the working hand ${fromBody(working.palm).toFixed(3)} m ahead of the shoulders, the support hand ${fromBody(support.palm).toFixed(3)} m`).toBeLessThan(fromBody(support.palm))
        expect(working.palm.y, `${id}: the working hand above the support hand`).toBeGreaterThan(support.palm.y)
      }, 60000)
    }
  }
})
