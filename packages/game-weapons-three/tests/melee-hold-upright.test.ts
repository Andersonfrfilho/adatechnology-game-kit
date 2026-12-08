import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { itemModels } from '@adatechnology/game-items-three'
import { MELEE_GRIPS } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { buildItemWeaponModel } from '../src/weapon-item-model'
import { holdOfProp } from '../src/fx/hand-hold'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// How a melee weapon is held (owner, 2026-12-08): upright at rest, never lying forward; in two hands the left low at the base of the handle with its palm toward the right, the right
// higher up with its palm toward the left, the palms facing each other across the handle and the thumbs toward the head.

const palmOf = (quaternion: THREE.Quaternion): THREE.Vector3 => new THREE.Vector3(0, -1, 0).applyQuaternion(quaternion)
// `HandPose` z runs away from the thumb on the right hand and toward it on the left
const thumbOf = (quaternion: THREE.Quaternion, side: 'R' | 'L'): THREE.Vector3 => new THREE.Vector3(0, 0, side === 'R' ? -1 : 1).applyQuaternion(quaternion)

describe('the two-hand grip of a melee weapon', () => {
  const twoHanded = Object.entries(MELEE_GRIPS).filter(([, grip]) => grip.hands !== 'one').map(([id]) => id)
  for (const id of twoHanded) {
    const model = buildItemWeaponModel(THREE, { id }, itemModels)
    if (!model?.getObjectByName('support')) continue
    it(`${id}: the left hand is at the base, the palms face each other across the handle, the thumbs toward the head`, () => {
      const hold = holdOfProp(THREE, model, 'melee_blade', 1)
      const right = hold.right!
      const left = hold.left!
      expect(left.offset.x, 'the left hand is farther from the head than the right').toBeLessThan(right.offset.x)
      expect(palmOf(right.quaternion).dot(palmOf(left.quaternion)), 'the palms face each other').toBeLessThan(-0.95)
      // each palm faces the handle's axis (y = z = 0 of the model): the fingers wrap round it, not the back of the hand
      const haft = (name: string, offset: THREE.Vector3): THREE.Vector3 => new THREE.Vector3(0, 0, model.getObjectByName(name)!.position.z - offset.z).normalize()
      expect(palmOf(right.quaternion).dot(haft('handle', right.offset)), 'the right palm faces the handle').toBeGreaterThan(0.9)
      expect(palmOf(left.quaternion).dot(haft('support', left.offset)), 'the left palm faces the handle').toBeGreaterThan(0.9)
      expect(thumbOf(right.quaternion, 'R').x, 'the right thumb toward the head').toBeGreaterThan(0.95)
      expect(thumbOf(left.quaternion, 'L').x, 'the left thumb toward the head').toBeGreaterThan(0.95)
    })
  }
})

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const setupRoom = (camera: 'first' | 'third'): TestRoom => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.6, -11])
  return room
}

/** The way from the handle to the head of the tool in hand, in the world: the model's own x (its head at +x). */
const handleAxis = (room: TestRoom, id: string): THREE.Vector3 => {
  const models: THREE.Object3D[] = []
  room.scene.traverse((node) => {
    if (node.name !== 'weapon-in-hand') return
    const model = node.getObjectByName(id)
    if (model && node.visible) models.push(model)
  })
  expect(models.length, `${id} is in a hand`).toBe(1)
  models[0]!.updateWorldMatrix(true, false)
  return new THREE.Vector3(1, 0, 0).applyQuaternion(models[0]!.getWorldQuaternion(new THREE.Quaternion()))
}

describe('a melee weapon at rest', () => {
  for (const camera of ['first', 'third'] as const) {
    for (const id of ['axe', 'machete', 'katana', 'knife']) {
      it(`${id} stands upright in the ${camera} person, not lying forward`, () => {
        const room = setupRoom(camera)
        room.setTool(id)
        for (let frame = 0; frame < 90; frame++) room.update(1 / 60)
        const axis = handleAxis(room, id)
        // within 45° of up: carried head up before the chest, never pointing at what is ahead
        expect(axis.y, `${id} ${camera}: handle to head ${axis.toArray().map((value) => value.toFixed(2)).join(', ')}`).toBeGreaterThan(Math.cos(Math.PI / 4))
      }, 60000)
    }
  }

  it('a machete may go to two hands, a knife stays in one', () => {
    const room = setupRoom('third')
    room.setTool('machete')
    expect(room.tool.hands).toBe(1)
    expect(room.tool.setHands(2)).toBe(2)
    room.setTool('knife')
    expect(room.tool.setHands(2), 'a knife stays in one hand').toBe(1)
  }, 60000)
})
