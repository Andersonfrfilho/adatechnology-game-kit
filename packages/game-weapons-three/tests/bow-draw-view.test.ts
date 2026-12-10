import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'

import { createWeaponsTestModule } from '../src'
import { BOW_ANCHOR } from '../src/fx/view-hold'
import { VIEWMODEL_NODE_NAME } from '../src/laser-raycast'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// A bow drawn in first person comes up to the eye: the nock at the anchor under it, the arrow on the string along the aim. The bow stayed low where the body holds it at rest and the drawn
// string ran from it up out of the view to the eye, the arrow pointing at the sky (owner's review, 2026-12-01).

const SECONDARY_BUTTON = 2
const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const drawnBow = (id: string, drawn: boolean): { nock: THREE.Vector3; along: number } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const canvas = document.createElement('canvas')
  container.appendChild(canvas)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: createFirstPersonArms(THREE, {}) })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false })))
  room.setCameraMode('first')
  room.look([0, 1.7, 5], [0, 1.7, -11])
  room.setTool(id)
  for (let frame = 0; frame < 30; frame++) room.update(1 / 60)
  if (drawn) canvas.dispatchEvent(new MouseEvent('mousedown', { button: SECONDARY_BUTTON, bubbles: true }))
  for (let frame = 0; frame < 90; frame++) room.update(1 / 60)
  const gun = room.scene.getObjectByName(VIEWMODEL_NODE_NAME)!
  gun.updateWorldMatrix(true, true)
  room.camera.updateMatrixWorld(true)
  const string = gun.getObjectByName('muzzle')!.parent!
  const nock = room.camera.worldToLocal(string.getWorldPosition(new THREE.Vector3()))
  const tip = room.camera.worldToLocal(gun.getObjectByName('muzzle')!.getWorldPosition(new THREE.Vector3()))
  return { nock, along: tip.clone().sub(nock).normalize().dot(new THREE.Vector3(0, 0, -1)) }
}

describe('a bow drawn in first person comes up to the eye', () => {
  it.each(['bow_compound', 'recurve_bow'])('%s: drawn, the nock is at the anchor under the eye and the arrow lies along the aim', (id) => {
    const { nock, along } = drawnBow(id, true)
    expect(nock.distanceTo(new THREE.Vector3(...BOW_ANCHOR)), `the nock at (${nock.toArray().map((n) => n.toFixed(3))})`).toBeLessThan(0.015)
    expect(along, 'the arrow along the aim').toBeGreaterThan(0.98)
  }, 60000)

  it('at rest the bow is held where the body holds it, below the anchor', () => {
    const { nock } = drawnBow('bow_compound', false)
    expect(nock.distanceTo(new THREE.Vector3(...BOW_ANCHOR))).toBeGreaterThan(0.1)
  }, 60000)
})
