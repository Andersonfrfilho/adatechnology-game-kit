/**
 * Third person, through every blow of every melee family, right- and left-handed, drawn frame by frame at 60 fps: the working arm's pose on the way up and on the way back is a
 * person's. Owner, 2026-12-11: the forearm folds against the arm (the hand at the shoulder, the blade behind the head). The windup and the recovery asked the hand at 19-26 cm of the
 * shoulder, the elbow folded to 130-143 degrees. The ceiling was written before the fix, is never raised, and has no list of exceptions: the elbow bends no more than `ELBOW_MAX`
 * at any frame. The tip's clearance of the head and the blade's roll in the strike are other roots (the clearance carry-out, the forearm's turn) and are not asserted here.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, elbowFlexionOf, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const DEGREES = 180 / Math.PI
/** The most the elbow bends (degrees from straight) at any frame of a blow outside the impact: a person's windup is a bent elbow, not a folded one. */
const ELBOW_MAX = 130
/** Frames of a blow measured from the press: past the longest family blow. */
const BLOW_FRAMES = 50

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type Worst = { elbow: number; frame: { elbow: string } }

const measure = (id: string, hand: 'R' | 'L'): Worst => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: hand })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode('third')
  room.look([0, 1.7, 5], [0, 1.6, -11])
  room.setTool(id)
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  const arm = hand === 'R' ? avatar.rig.arms[1]! : avatar.rig.arms[0]!
  const shoulderNode = arm.g as unknown as THREE.Object3D
  const elbowNode = arm.el as unknown as THREE.Object3D
  const family = MELEE_FAMILIES.find((candidate) => candidate.weapons.includes(id))!
  const worst: Worst = { elbow: 0, frame: { elbow: '' } }
  const wrist = new THREE.Vector3()
  const shoulder = new THREE.Vector3()
  const elbow = new THREE.Vector3()
  for (let blow = 0; blow < Math.max(1, family.blows.length); blow++) {
    room.use()
    for (let frame = 0; frame < BLOW_FRAMES; frame++) {
      room.update(1 / 60)
      avatar.root.updateMatrixWorld(true)
      shoulderNode.getWorldPosition(shoulder)
      elbowNode.getWorldPosition(elbow)
      elbowNode.getObjectByName(`hand_group_${hand}`)!.getWorldPosition(wrist)
      const bend = elbowFlexionOf(shoulder, elbow, wrist) * DEGREES
      const label = `${family.id} blow ${blow + 1}, frame ${frame}`
      if (bend > worst.elbow) {
        worst.elbow = bend
        worst.frame.elbow = label
      }
    }
  }
  return worst
}

const ids = [...new Set(MELEE_FAMILIES.flatMap((family) => family.weapons))].filter((id) => arsenal.weapons.has(id))

for (const hand of ['R', 'L'] as const) {
  describe(`third person, ${hand === 'R' ? 'right' : 'left'}-handed: through every blow the arm's pose is a person's`, () => {
    it('the families have tools', () => expect(ids.length).toBeGreaterThan(15))
    it.each(ids)(`${hand} %s`, (id) => {
      const w = measure(id, hand)
      expect(w.elbow, `the elbow folds (${w.frame.elbow})`).toBeLessThanOrEqual(ELBOW_MAX)
    }, 120000)
  })
}
