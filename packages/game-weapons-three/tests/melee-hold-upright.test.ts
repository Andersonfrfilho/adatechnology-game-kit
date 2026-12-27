import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { itemModels } from '@adatechnology/game-items-three'
import { HAND_FIST } from '@adatechnology/game-contracts'
import { MELEE_GRIPS } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { buildItemWeaponModel } from '../src/weapon-item-model'
import { holdOfProp, oneHandAtBase } from '../src/fx/hand-hold'
import { WIND_UP } from '../src/fx/wind-up'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// How a melee weapon is held (owner, 2026-12-08): upright at rest, never lying forward; in two hands the left low at the base of the handle with its palm toward the right, the right
// higher up with its palm toward the left, the palms facing each other across the handle, the knuckles toward the blade and the thumbs toward the head.

const palmOf = (quaternion: THREE.Quaternion): THREE.Vector3 => new THREE.Vector3(0, -1, 0).applyQuaternion(quaternion)
// `HandPose` z runs away from the thumb on the right hand and toward it on the left
const thumbOf = (quaternion: THREE.Quaternion, side: 'R' | 'L'): THREE.Vector3 => new THREE.Vector3(0, 0, side === 'R' ? -1 : 1).applyQuaternion(quaternion)

describe('a tool on a haft taken in one hand', () => {
  const either = Object.entries(MELEE_GRIPS).filter(([, grip]) => grip.hands !== 'one').map(([id]) => id)
  for (const id of either) {
    const model = buildItemWeaponModel(THREE, { id }, itemModels)
    if (!model?.getObjectByName('support')) continue
    it(`${id}: the one fist closes at the base of the handle, where the lower hand of two was, with its own wrap`, () => {
      const hold = holdOfProp(THREE, model, 'melee_blade', 1)
      const one = oneHandAtBase(hold, 'R')
      expect(one.left, 'no other hand').toBeNull()
      expect(one.right!.offset.x, 'along the haft, at the base grip').toBeCloseTo(hold.left!.offset.x, 9)
      expect(one.right!.quaternion.angleTo(hold.right!.quaternion), 'the same wrap as the working hand of two').toBeLessThan(1e-9)
      const mirrored = oneHandAtBase(hold, 'L')
      expect(mirrored.left!.offset.x, 'in the left hand too').toBeCloseTo(hold.left!.offset.x, 9)
    })
  }
})

describe('the two-hand grip of a melee weapon', () => {
  const twoHanded = Object.entries(MELEE_GRIPS).filter(([, grip]) => grip.hands !== 'one').map(([id]) => id)
  for (const id of twoHanded) {
    const model = buildItemWeaponModel(THREE, { id }, itemModels)
    if (!model?.getObjectByName('support')) continue
    it(`${id}: the left palm slides along the haft, on its own side of it, through where it rests`, () => {
      const hold = holdOfProp(THREE, model, 'melee_blade', 1)
      const { from, to } = hold.slideLeft!
      // the haft's axis at the support and at the handle: a slanted one (a machete's handle) is followed, never crossed
      const [handle, support] = [model.getObjectByName('handle')!.position, model.getObjectByName('support')!.position]
      const offAxis = (at: THREE.Vector3): THREE.Vector3 => at.clone().sub(support.clone().lerp(handle, (at.x - support.x) / (handle.x - support.x)))
      const rest = offAxis(hold.left!.offset)
      for (const end of [from, to]) expect(offAxis(end).distanceTo(rest), 'as far off the haft, on the same side, at either end').toBeLessThan(0.001)
    })
  }
  for (const id of twoHanded) {
    const model = buildItemWeaponModel(THREE, { id }, itemModels)
    if (!model?.getObjectByName('support')) continue
    it(`${id}: the left hand is at the base, the palms face each other across the handle, the thumbs toward the head`, () => {
      const hold = holdOfProp(THREE, model, 'melee_blade', 1)
      const right = hold.right!
      const left = hold.left!
      expect(left.offset.x, 'the left hand is farther from the head than the right').toBeLessThan(right.offset.x)
      expect(palmOf(right.quaternion).dot(palmOf(left.quaternion)), 'the palms face each other').toBeLessThan(-0.95)
      // each palm faces the handle's axis (the line along x through its grip), across the fingers' way (the palm's middle sits back from the hollow along them, `HAND_FIST.along`):
      // the fingers wrap round it, not the back of the hand
      const haft = (name: string, offset: THREE.Vector3, quaternion: THREE.Quaternion): THREE.Vector3 => {
        const on = model.getObjectByName(name)!.position
        const toAxis = new THREE.Vector3(0, on.y - offset.y, on.z - offset.z)
        const fingers = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion)
        return toAxis.addScaledVector(fingers, -toAxis.dot(fingers)).normalize()
      }
      expect(palmOf(right.quaternion).dot(haft('handle', right.offset, right.quaternion)), 'the right palm faces the handle').toBeGreaterThan(0.9)
      expect(palmOf(left.quaternion).dot(haft('support', left.offset, left.quaternion)), 'the left palm faces the handle').toBeGreaterThan(0.9)
      // the knuckles toward the edge (+z), so a blow lands where they point
      expect(new THREE.Vector3(1, 0, 0).applyQuaternion(right.quaternion).z, 'the right knuckles toward the edge').toBeGreaterThan(0.95)
      expect(new THREE.Vector3(1, 0, 0).applyQuaternion(left.quaternion).z, 'the left knuckles toward the edge').toBeGreaterThan(0.95)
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
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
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

describe('a two-hand tool at rest in the first person, at a low ready', () => {
  for (const id of ['axe', 'pickaxe', 'sledgehammer', 'katana']) {
    it(`${id}: both hands are seen on the handle and the head stands at the edge of the view, not over its right half`, () => {
      const container = document.createElement('div')
      document.body.appendChild(container)
      const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
      const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms })
      rooms.push(room)
      expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
      room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }), { strikeClips: ATTACK_CLIPS }))
      room.setCameraMode('first')
      room.look([0, 1.7, 5], [0, 1.6, -11])
      room.setTool(id)
      for (let frame = 0; frame < 90; frame++) room.update(1 / 60)
      room.camera.updateMatrixWorld(true)
      arms.root.updateMatrixWorld(true)
      for (const side of ['R', 'L'] as const) {
        const seen = arms.handPose(side).position.clone().applyMatrix4(arms.root.matrixWorld).project(room.camera)
        expect(Math.max(Math.abs(seen.x), Math.abs(seen.y)), `${side} hand in the view (${seen.x.toFixed(2)}, ${seen.y.toFixed(2)})`).toBeLessThan(0.95)
      }
      // the head: the outer quarter of the tool's length, in its own space
      const tool = room.scene.getObjectByName('weapon-in-hand')!.getObjectByName(id)!
      tool.updateWorldMatrix(true, true)
      const toLocal = tool.matrixWorld.clone().invert()
      const box = new THREE.Box3()
      tool.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh) return
        mesh.geometry.computeBoundingBox()
        box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(toLocal.clone().multiply(mesh.matrixWorld)))
      })
      box.min.x = box.max.x - (box.max.x - box.min.x) * 0.25
      const head = box.getCenter(new THREE.Vector3()).applyMatrix4(tool.matrixWorld).project(room.camera)
      expect(head.x, `the head toward the edge of the view (${head.x.toFixed(2)}, ${head.y.toFixed(2)})`).toBeGreaterThan(0.6)
    }, 60000)
  }
})

/**
 * Two fists on a haft with the haft seen between them: each fist reaches about `HAND_FIST.thumbSide` from its middle along the haft (toward the thumb and toward the little finger),
 * and 2 cm of haft shows between them. Fists that touch (a bat's 9.4 cm, a sledgehammer's 9.9) read as one fist at the end of the handle.
 */
const TWO_FISTS = 2 * HAND_FIST.thumbSide + 0.02

describe('a tool made for two hands carried at rest in the third person', () => {
  const twoHanded = Object.entries(MELEE_GRIPS).filter(([, grip]) => grip.hands === 'two').map(([id]) => id)
  for (const id of twoHanded) {
    if (!buildItemWeaponModel(THREE, { id }, itemModels)?.getObjectByName('support')) continue
    it(`${id}: the right hand closes up the haft from the left, two fists apart (owner, 2026-12-08: not one fist at the end of the handle)`, () => {
      const room = setupRoom('third')
      room.setTool(id)
      for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
      const targets = room.handState().targets!
      const right = new THREE.Vector3(...targets.R!.position)
      const left = new THREE.Vector3(...targets.L!.position)
      // along the haft toward the head: the model's own x
      const between = right.sub(left)
      const apart = between.dot(handleAxis(room, id))
      expect(apart, `${id}: the right fist ${(apart * 100).toFixed(1)} cm up the haft from the left`).toBeGreaterThanOrEqual(TWO_FISTS)
      // seen from the working side (the body looks down -z, its right is +x), the near fist does not hide the far one: they stand two fists apart across the view
      const seen = Math.hypot(between.y, between.z)
      expect(seen, `${id}: from the right side the fists ${(seen * 100).toFixed(1)} cm apart`).toBeGreaterThanOrEqual(TWO_FISTS)
    }, 60000)
  }
})

describe('a throw held charged (G held)', () => {
  /** Where the tool in hand is, in the world: the middle of its box. */
  const toolCentre = (room: TestRoom, id: string): THREE.Vector3 => {
    const tool = room.scene.getObjectByName('weapon-in-hand')?.getObjectByName(id)
    expect(tool, `${id} is in a hand`).toBeTruthy()
    return new THREE.Box3().setFromObject(tool!).getCenter(new THREE.Vector3())
  }
  for (const camera of ['first', 'third'] as const) {
    it(`axe, ${camera} person: the arm goes back no farther than the wind-up and stays there, the axe in the frame`, () => {
      const room = setupRoom(camera)
      room.setTool('axe')
      for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
      const rest = new THREE.Vector3(...room.handState().targets!.R!.position)
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG' }))
      const grips: THREE.Vector3[] = []
      for (let frame = 0; frame < 150; frame++) {
        room.update(1 / 60)
        if (frame === 89 || frame === 149) grips.push(new THREE.Vector3(...room.handState().targets!.R!.position))
      }
      // the body looks down -z: back is +z, up is +y; the wind-up's own reach plus the slack of the arm taking it
      const moved = grips[1]!.clone().sub(rest)
      const rule = WIND_UP[camera === 'first' ? 'view' : 'body']
      expect(moved.z, `back ${moved.z.toFixed(3)} m`).toBeLessThan(rule.back + 0.05)
      expect(moved.length(), 'the arm is drawn back').toBeGreaterThan(0.05)
      expect(moved.y, `up ${moved.y.toFixed(3)} m`).toBeLessThan(rule.up + 0.05)
      expect(grips[1]!.distanceTo(grips[0]!), 'held, the wind-up stays where it got to').toBeLessThan(0.01)
      // the axe stays on the screen the room renders: in third person the camera over the shoulder (`applyCamera`), not the eye
      const back = room.applyCamera()
      const onScreen = toolCentre(room, 'axe').project(room.camera)
      back()
      expect(Math.abs(onScreen.x), `axe on screen x ${onScreen.x.toFixed(2)}`).toBeLessThan(1)
      expect(Math.abs(onScreen.y), `axe on screen y ${onScreen.y.toFixed(2)}`).toBeLessThan(1)
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG' }))
    }, 60000)
  }
})
