import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { HAND_FIST } from '@adatechnology/game-contracts'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { VIEWMODEL_NODE_NAME } from '../src/laser-raycast'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const PRIMARY_BUTTON = 0
const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/**
 * Where the bow hand closes on the riser and the draw hand hooks the string, world, as each camera draws them: the riser through the hollow of the bow hand's fist (`HAND_FIST`, the palm on
 * it), the string in the draw hand's hook, and the grip at arm's length while only the string comes back.
 */
const measure = (room: TestRoom, arms: ReturnType<typeof createFirstPersonArms>, mode: 'first' | 'third') => {
  const gun = room.scene.getObjectByName(VIEWMODEL_NODE_NAME)!
  gun.updateWorldMatrix(true, true)
  room.camera.updateMatrixWorld(true)
  const string = gun.getObjectByName('muzzle')!.parent!
  const bow = string.parent!
  const grip = bow.localToWorld(new THREE.Vector3(-0.006, -0.01, 0))
  const nock = string.getWorldPosition(new THREE.Vector3())
  const pose = (side: 'R' | 'L'): { at: THREE.Vector3; turn: THREE.Quaternion } => {
    if (mode === 'first') {
      const hand = arms.handPose(side)
      return { at: room.camera.localToWorld(hand.position.clone()), turn: room.camera.quaternion.clone().multiply(hand.quaternion) }
    }
    const hand = room.avatar?.reached?.(side)
    if (!hand) throw new Error(`no ${side} hand`)
    return { at: new THREE.Vector3(...hand.position), turn: new THREE.Quaternion(...hand.quaternion) }
  }
  const bowHand = pose('L')
  const hollow = bowHand.at.clone().add(new THREE.Vector3(HAND_FIST.along, -HAND_FIST.depth, 0).applyQuaternion(bowHand.turn))
  const palm = new THREE.Vector3(0, -1, 0).applyQuaternion(bowHand.turn)
  return {
    hollowToGrip: hollow.distanceTo(grip),
    palmToGrip: grip.clone().sub(bowHand.at).dot(palm),
    stringHandToNock: pose('R').at.distanceTo(nock),
    gripFromEye: grip.distanceTo(room.camera.position),
  }
}

describe('a drawn bow in the hands', () => {
  it.each(['first', 'third'] as const)('%s person: the bow hand closes round the riser held at arm\'s length, the draw hand on the nock, as the draw goes 0, full, and creeps back', async (mode) => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const canvas = document.createElement('canvas')
    container.appendChild(canvas)
    const arms = createFirstPersonArms(THREE, {})
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: Object.assign(stubRenderer(), { domElement: canvas }), ui: false, arsenal, firstPersonArms: arms })
    rooms.push(room)
    expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
    room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { cascade: false })))
    room.setCameraMode(mode)
    room.look([0, 1.7, 5], [0, 1.7, -11])
    room.setTool('recurve_bow')
    for (let frame = 0; frame < 30; frame++) room.update(1 / 60)
    const held = (label: string): ReturnType<typeof measure> => {
      const at = measure(room, arms, mode)
      expect(at.hollowToGrip, `${label}: the riser in the hollow of the bow hand`).toBeLessThanOrEqual(0.02)
      expect(at.palmToGrip, `${label}: the bow hand's palm toward the riser`).toBeGreaterThan(0)
      expect(at.stringHandToNock, `${label}: the draw hand on the nock`).toBeLessThanOrEqual(0.03)
      return at
    }
    held('at rest')
    canvas.dispatchEvent(new MouseEvent('mousedown', { button: PRIMARY_BUTTON, bubbles: true }))
    // the room reads the held button on the wall clock
    await new Promise((resolve) => setTimeout(resolve, 300))
    const reach: number[] = []
    // raised (0.5 s), full draw (2 s), tired (14 s) and crept back toward 0.6 of the draw (18 s)
    for (const [label, frames] of [['raised', 30], ['full draw', 90], ['tired', 720], ['crept back', 240]] as const) {
      for (let frame = 0; frame < frames; frame++) room.update(1 / 60)
      reach.push(held(label).gripFromEye)
    }
    expect(Math.max(...reach) - Math.min(...reach), 'the riser stays at arm\'s length while the string comes back and creeps forward').toBeLessThanOrEqual(0.02)
    expect(Math.min(...reach), 'the riser at arm\'s length').toBeGreaterThan(0.55)
  }, 120000)
})
