/**
 * The blow's joint track starts on the arm as it is drawn. Third person, every tool of every melee family, right- and left-handed, at the first frame of a blow (the tool still held
 * at rest, where the drawn arm holds it with room to spare): the track's hand (`armForward` of its first state, carried by its chest) is the drawn hand within `TURN_MOST`, in the
 * frame of `HandPose` itself, with no fixed turn taken off; and neither the forearm's twist nor the elbow's swivel of that state is within `INSIDE` of its end.
 *
 * Owner's blow, 2026-12-11: the chain's forearm counted its twist from the thumb turned down, half a turn off the drawn arm (`strikeArmSpecOf`, the hinge's sign). At rest it held
 * the tool only with the twist and the swivel at their ends and the hand 29-57° off the drawn one, and every blow marched from there: the twist at its end in 49% of the frames.
 * The ceilings were written with the fix and have no list of exceptions.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { ARM_POSE_SIZE, ARM_STATE_SIZE, armBlend, armForward } from '@adatechnology/game-characters'
import { ARM_REACH, createFirstPersonArms, createPlayerAvatar, HAND_GROUP_BASIS, strikeArmSpecOf, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const DEGREES = 180 / Math.PI
/** The most the track's hand may be off the drawn one at rest (degrees). */
const TURN_MOST = 2
/** How far inside its end (radians) the twist and the swivel are at rest. */
const INSIDE = 0.05
/** Frames waited for the blow's track after the press. */
const WAIT = 10

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const pose = new Float64Array(ARM_POSE_SIZE)
const state = new Float64Array(ARM_STATE_SIZE)

const measure = (id: string, hand: 'R' | 'L'): { off: number; twist: number; swivel: number } => {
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
  const handNode = (hand === 'R' ? avatar.rig.arms[1]! : avatar.rig.arms[0]!).el as unknown as THREE.Object3D
  const groupNode = handNode.getObjectByName(`hand_group_${hand}`)!
  const basis = HAND_GROUP_BASIS[hand]
  const toPose = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...basis.x), new THREE.Vector3(...basis.y), new THREE.Vector3(...basis.z)))
  room.use()
  for (let frame = 0; frame < WAIT; frame++) {
    room.update(1 / 60)
    const track = room.handState().targets?.strike?.track
    if (!track || track.hand !== hand) continue
    avatar.root.updateMatrixWorld(true)
    const drawn = groupNode.getWorldQuaternion(new THREE.Quaternion()).multiply(toPose)
    // the track at the frame's own time: the hold the blow starts from, one frame into the windup's ease
    const spec = strikeArmSpecOf(track.hand, track.bones, track.reference)
    let k = 0
    while (k < track.count - 2 && track.times[k + 1]! <= track.time) k++
    const span = track.times[k + 1]! - track.times[k]!
    const share = span > 0 ? Math.max(0, Math.min(1, (track.time - track.times[k]!) / span)) : 0
    armBlend(spec, track.shoulder, track.states, k * ARM_STATE_SIZE, track.states, (k + 1) * ARM_STATE_SIZE, share, state, 0)
    armForward(spec, track.shoulder, state, 0, pose, 0)
    const fk = new THREE.Quaternion(pose[6]!, pose[7]!, pose[8]!, pose[9]!).premultiply(new THREE.Quaternion().fromArray(track.chest.quaternion))
    return { off: 2 * Math.acos(Math.min(1, Math.abs(fk.dot(drawn)))) * DEGREES, twist: Math.abs(state[4]!), swivel: Math.abs(state[3]!) }
  }
  throw new Error(`${id}: no track within ${WAIT} frames of the press`)
}

const ids = [...new Set(MELEE_FAMILIES.flatMap((family) => family.weapons))].filter((id) => arsenal.weapons.has(id))

for (const hand of ['R', 'L'] as const) {
  describe(`${hand === 'R' ? 'right' : 'left'}-handed: the blow's track starts on the drawn arm`, () => {
    it('the families have tools', () => expect(ids.length).toBeGreaterThan(15))
    it.each(ids)(`${hand} %s`, (id) => {
      const w = measure(id, hand)
      expect(w.off, "the track's hand off the drawn one at rest (°)").toBeLessThanOrEqual(TURN_MOST)
      expect(w.twist, "the forearm's twist at rest (rad)").toBeLessThanOrEqual(ARM_REACH.wristTwist - INSIDE)
      expect(w.swivel, "the elbow's swivel at rest (rad)").toBeLessThanOrEqual(ARM_REACH.elbowSwivel - INSIDE)
    }, 120000)
  })
}
