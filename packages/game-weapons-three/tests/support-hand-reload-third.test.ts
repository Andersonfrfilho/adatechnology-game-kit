import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { HandTargets } from '@adatechnology/game-contracts'
import { createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, keyR, stubRenderer } from './support/reload-room'

// Through a reload in third person the support hand stays on the forend or pump it holds (`HandTargets.slideL`): it slides along it to where the arm reaches, never floats off it.
// A gun lowered to be reloaded is not held up before the eye, so the arms reach with no view bend there (`slideL.heldUp`): with the bend kept, the Remington's left palm stood
// 3 to 4.3 cm off its pump for the whole reload.
const OFF_SHAFT = 0.02

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const offSegment = (point: readonly number[], from: readonly number[], to: readonly number[]): number => {
  const p = new THREE.Vector3(...(point as [number, number, number]))
  return new THREE.Line3(new THREE.Vector3(...(from as [number, number, number])), new THREE.Vector3(...(to as [number, number, number]))).closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p)
}

/** The most the support palm stood off its shaft on any frame of the reload it held the shaft on (no magazine or part fetched). */
const worstOffShaft = (id: string): { readonly worst: number; readonly frames: number } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const avatar = toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }))
  let asked: HandTargets | null = null
  const reach = avatar.reach.bind(avatar)
  avatar.reach = (targets: HandTargets | null, view?: Parameters<typeof reach>[1]): void => {
    asked = targets
    reach(targets, view)
  }
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(avatar)
  room.setCameraMode('third')
  room.look([0, 1.7, 5], [0, 1.6, -11])
  room.setTool(id)
  for (let i = 0; i < 40; i++) room.update(1 / 60)
  for (let n = 0; room.tool.ammo > 0 && n < 200; n++) {
    room.use()
    for (let i = 0; i < 6; i++) room.update(1 / 60)
  }
  for (let i = 0; i < 90; i++) room.update(1 / 60)
  keyR()
  let worst = 0
  let frames = 0
  let started = false
  for (let frame = 0; frame < 60 * 30; frame++) {
    asked = null
    room.update(1 / 60)
    if (room.tool.reloading) started = true
    else if (started) break
    const targets = asked as HandTargets | null
    const shaft = targets?.slideL
    const palm = avatar.reached(targets?.working === 'L' ? 'R' : 'L')
    if (!started || !shaft || shaft.away || !palm) continue
    frames++
    worst = Math.max(worst, offSegment(palm.position, shaft.from, shaft.to))
  }
  return { worst, frames }
}

describe('the support hand stays on its forend or pump through a reload, third person', () => {
  for (const id of ['remington_870', 'kel_tec_ksg', 'fn_m240b']) {
    it(id, () => {
      const { worst, frames } = worstOffShaft(id)
      expect(frames, 'frames with the hand on its shaft').toBeGreaterThan(0)
      expect(worst, `the support palm ${worst.toFixed(3)} m off its shaft`).toBeLessThanOrEqual(OFF_SHAFT)
    })
  }
})
