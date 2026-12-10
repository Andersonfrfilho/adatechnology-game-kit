import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { ARM_REACH, createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { meleeFamilyOf } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// Aimed past the reach (specs/golpe-na-mira-design.md §0 R3): a 1.60 m body under a view aimed level over its shoulder has no hold the arm gives anywhere on the aim's line. The
// blow swings through the air at its reach toward what is aimed at: the working palm stays on its grip through every blow, never stretched to a point the arm cannot reach (it was
// decided at the bracket's near end, behind the eye: the knife's palm 0.33 m off its grip, the machete's 0.12 m). Third person: the first person's arms still miss their grip by 2 to
// 5 cm in these blows for the cause every 1p blow shares (specs/golpe-na-mira-design.md §12.7, the windup and recovery not asked of the arm), measured in `melee-grip`.

/** How far (m) the drawn palm may be from the grip it is asked: the melee suites' own (`melee-grip`, `melee-hands-first`). */
const ON_GRIP = 0.02
const TOOLS = ['knife', 'machete'] as const

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** The worst distance (m) of the drawn right palm from its target through the family's blows, and the frame it is at. */
const worstPalm = (id: string): { off: number; frame: string } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false, heightMetres: 1.6 })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode('third')
  room.look([0, 1.7, 5], [0, 1.6, -11])
  const palm = (): THREE.Vector3 | null => {
    const arm = avatar.rig.arms[1]!
    const group = (arm.el as unknown as THREE.Object3D).getObjectByName('hand_group_R')
    if (!group) return null
    avatar.root.updateMatrixWorld(true)
    const turn = group.getWorldQuaternion(new THREE.Quaternion())
    const scale = (arm.g as unknown as THREE.Object3D).getWorldScale(new THREE.Vector3()).y
    return group.getWorldPosition(new THREE.Vector3()).addScaledVector(new THREE.Vector3(0, -1, 0).applyQuaternion(turn), ARM_REACH.palm * scale)
  }
  const worst = { off: 0, frame: 'held' }
  room.setTool(id)
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  const blows = Math.max(2, meleeFamilyOf(id)?.blows.length ?? 1)
  for (let blow = 0; blow < blows; blow++) {
    room.use()
    for (let i = 0; i < 50; i++) {
      room.update(1 / 60)
      const target = room.handState().targets?.R
      const drawn = palm()
      if (!target || !drawn) continue
      const off = drawn.distanceTo(new THREE.Vector3(...target.position))
      if (off > worst.off) Object.assign(worst, { off, frame: `blow ${blow + 1}, frame ${i}` })
    }
  }
  return worst
}

describe('a blow aimed past the reach swings at the reach, the hand on its grip', () => {
  it.each(TOOLS)('third person, a 1.60 m body aimed level, %s', (id) => {
    const { off, frame } = worstPalm(id)
    expect(off, `the palm is stretched off its grip (${frame})`).toBeLessThan(ON_GRIP)
  }, 120000)
})
