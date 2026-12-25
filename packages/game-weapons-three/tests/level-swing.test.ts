/**
 * Third person, a level swing aimed ahead at the eyes' height, right- and left-handed: a person's. Owner, 2026-12-25: the baseball bat went over the head with the trunk bent down. Nothing
 * measured it: the trunk bent all its commit at whatever height the blow was aimed (the shoulders 14 cm down, the wrists 54 cm over them, the arms straight), and it turned past the
 * target by the hips' and the chest's whole range over the clip's own turn, 79 degrees at the impact and 180 at the follow-through's end, so both hands went round behind the back.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const DEGREES = 180 / Math.PI
/** The most a wrist goes over the shoulders at the impact (m): the hands meet what is at the eyes' height at the chest's to the chin's, the tool raised to it. */
const HANDS_OVER = 0.3
/** The most the trunk leans off upright at the impact (degrees). */
const LEAN = 15
/** The most the chest is turned off the target at the impact, and past it at any frame (degrees): the thoracolumbar turn and the hips' together, a little over a right angle in no blow. */
const TURN_AT_IMPACT = 45
const TURN_PAST = 90
/** The least the trunk winds back before the strike (degrees). */
const WOUND = 20
/** How far (m) behind the shoulders' line a wrist may be at any frame: beside the shoulder, not behind the back. */
const BEHIND = 0.05

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const LEVEL = MELEE_FAMILIES.flatMap((family) =>
  family.attacks.filter((attack) => attack.stroke.pivot === 'shoulders' && attack.stroke.sweep?.up === 0).flatMap((attack) => family.weapons.filter((id) => arsenal.weapons.has(id)).map((id) => [id, attack] as const)),
)

for (const hand of ['R', 'L'] as const) {
  describe(`third person, ${hand === 'R' ? 'right' : 'left'}-handed: a level swing is level`, () => {
    it.each(LEVEL)(`${hand} %s`, (id, attack) => {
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

      const phases = phasesOfClip(ATTACK_CLIPS.find((clip) => clip.id === attack.clip)!)!
      const chest = avatar.rig.upper as unknown as THREE.Object3D
      const inverse = new THREE.Matrix4()
      const turn = new THREE.Quaternion()
      const at = new THREE.Vector3()
      // each side's shoulder and wrist, in the world and in the chest's frame (its front +z)
      const joints = (['L', 'R'] as const).map((side) => {
        const arm = side === 'R' ? avatar.rig.armR : avatar.rig.armL
        return { side, shoulder: arm.g as unknown as THREE.Object3D, wrist: (arm.el as unknown as THREE.Object3D).getObjectByName(`hand_group_${side}`)! }
      })
      // the chest's turn off the target (the look is -z), past it on the side the blow goes to
      const turned = (): number => {
        const front = at.set(0, 0, 1).applyQuaternion(chest.getWorldQuaternion(turn))
        return Math.atan2(-front.x, -front.z) * DEGREES * (hand === 'R' ? 1 : -1)
      }
      let wound = 0
      room.use()
      const impactFrame = Math.round(phases.impact * 60) - 1
      for (let frame = 0; frame < Math.round(phases.recover * 60); frame++) {
        room.update(1 / 60)
        avatar.root.updateMatrixWorld(true)
        const past = turned()
        wound = Math.min(wound, past)
        expect(past, `the trunk's turn past the target, frame ${frame}`).toBeLessThanOrEqual(TURN_PAST)
        inverse.copy(chest.matrixWorld).invert()
        for (const { side, wrist } of joints) expect(wrist.getWorldPosition(at).applyMatrix4(inverse).z, `the ${side} wrist behind the back, frame ${frame}`).toBeGreaterThanOrEqual(-BEHIND)
        if (frame !== impactFrame) continue
        expect(Math.abs(past), 'the chest faces what it hits').toBeLessThanOrEqual(TURN_AT_IMPACT)
        const up = at.set(0, 1, 0).applyQuaternion(chest.getWorldQuaternion(turn)).y
        expect(Math.acos(Math.min(1, up)) * DEGREES, 'the trunk bent at the impact').toBeLessThanOrEqual(LEAN)
        for (const { side, shoulder, wrist } of joints) {
          const height = wrist.getWorldPosition(at).y - shoulder.getWorldPosition(new THREE.Vector3()).y
          expect(height, `the ${side} hand over the shoulders at the impact`).toBeLessThanOrEqual(HANDS_OVER)
        }
      }
      expect(wound, 'the trunk winds back before the strike').toBeLessThanOrEqual(-WOUND)
    })
  })
}
