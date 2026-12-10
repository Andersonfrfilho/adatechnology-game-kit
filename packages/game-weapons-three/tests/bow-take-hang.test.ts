import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'

import { createWeaponsTestModule, projectileModel, splitArrowModel } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** How far the bow may move off the fist that holds it while the other hand takes an arrow from the floor (metres). */
const GRIP_DRIFT = 0.03

/** The rubber of the compound bow's riser (`models/bow.ts`, a 4 x 10 x 3.4 cm box, the first one drawn): the place the bow hand closes round. */
const riserGrip = (room: TestRoom): THREE.Object3D => {
  let found: THREE.Object3D | null = null
  room.scene.traverse((node) => {
    const geometry = (node as THREE.Mesh).isMesh ? (node as THREE.Mesh).geometry : null
    if (!geometry) return
    geometry.computeBoundingBox()
    const size = geometry.boundingBox!.getSize(new THREE.Vector3())
    if (Math.abs(size.x - 0.04) < 1e-4 && Math.abs(size.y - 0.1) < 1e-4 && Math.abs(size.z - 0.034) < 1e-4) found ??= node
  })
  if (!found) throw new Error('no riser grip on the bow in the hands')
  return found
}

/**
 * The page's path (`examples/test-room`): a compound bow in the hands, a shot at the floor, and E on the arrow lying there (aimed from the eye). The hand that draws the string takes it, the body squats
 * to it and stands back up, and all the while the bow stays in the bow hand: the riser's grip, seen from the fist (the body's left hand), moves no more than `GRIP_DRIFT` from where it
 * sat before the take, and both hands are back on the bow after.
 */
describe('a bow in hand while the other hand takes an arrow from the floor', () => {
  for (const mode of ['third', 'first'] as const) {
    it(`stays in the bow hand through the squat and the rise (${mode} person)`, () => {
      const container = document.createElement('div')
      document.body.appendChild(container)
      const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
      const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: createFirstPersonArms(THREE, {}), projectileModel: (quality) => projectileModel(THREE, quality), arrowPieces: (model, at, point) => splitArrowModel(THREE, model, at, point) })
      rooms.push(room)
      room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
      room.setAvatar(toRoomAvatar(avatar))
      room.setTool('bow_compound')
      for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
      room.look([0, 1.5, 0], [0, 0, -6])
      room.use()
      for (let frame = 0; frame < 240; frame++) room.update(1 / 60)
      // the bow reloaded from the quiver: the arrow taken goes into the quiver (an empty bow has it nocked on its string instead, `bow-take-nock.test.ts`)
      room.reload()
      for (let frame = 0; frame < 120; frame++) room.update(1 / 60)
      const arrow = room.scene.children.find((child) => /arrow/.test(child.name))
      if (!arrow) throw new Error('the arrow did not come to lie anywhere')
      const lying = new THREE.Box3().setFromObject(arrow).getCenter(new THREE.Vector3())
      room.setCameraMode('first')
      room.look([lying.x, 1.5, lying.z + 1.2], lying.toArray())
      for (let frame = 0; frame < 30; frame++) room.update(1 / 60)

      const fist = (avatar.rig.arms[0]!.el as unknown as THREE.Object3D).getObjectByName('hand_group_L')!
      const grip = riserGrip(room)
      const inFist = (): THREE.Vector3 => {
        avatar.root.updateMatrixWorld(true)
        room.scene.updateMatrixWorld(true)
        return fist.worldToLocal(grip.getWorldPosition(new THREE.Vector3()))
      }
      const seated = inFist()
      const reserve = room.tool.reserve
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))
      // E aims from the eye, as the page's print takes it; the body is then watched from the view under test
      room.setCameraMode(mode)
      let drift = 0
      let deepest = 0
      for (let frame = 0; frame < 240; frame++) {
        room.update(1 / 60)
        deepest = Math.max(deepest, room.avatarState().squat ?? 0)
        drift = Math.max(drift, inFist().distanceTo(seated))
      }
      // the take happened, down a squat and back up
      expect(room.tool.reserve).toBe(reserve + 1)
      expect(deepest).toBeGreaterThan(0.5)
      expect(room.avatarState().squat ?? 0).toBeLessThan(0.02)
      expect(drift).toBeLessThan(GRIP_DRIFT)
    })
  }
})
