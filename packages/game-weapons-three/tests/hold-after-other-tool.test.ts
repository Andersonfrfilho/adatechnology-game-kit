import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// The places of the hands are seated on a tool as it comes to them (`seatHands`). A palm in the middle of a part (a bow's riser) leaves it by either face, and the face was picked by
// the rounding of the turn the tool before had left the hands in: a bow taken after a shotgun whose bore was turned onto the crosshair was held 8 cm off its own hold, by the other
// face of the riser (left-handed-side.test.ts, 2026-12-07).

type View = 'first' | 'third'

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})
const roomFor = (view: View): TestRoom => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: createFirstPersonArms(THREE, {}) })
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false })))
  room.setCameraMode(view)
  room.look([0, 1.7, 5], [0, 1.6, -11])
  rooms.push(room)
  return room
}

/** The hand targets of `weapon` after the frames settle, in the camera's space (m): where the hands hold it, whatever the room drew before. */
const settledHold = (room: TestRoom, weapon: string): number[] => {
  room.setTool(weapon)
  for (let i = 0; i < 90; i++) room.update(1 / 60)
  room.camera.updateMatrixWorld(true)
  const targets = room.handState().targets
  return (['R', 'L'] as const).flatMap((side) => {
    const at = targets?.[side]?.position
    return at ? room.camera.worldToLocal(new THREE.Vector3(...at)).toArray() : []
  })
}

/** How far (m) a hand may be from where it holds the same tool taken first. */
const SAME_HOLD = 0.002

describe('a tool is held the same whatever tool the hands had before', () => {
  it.each([
    ['shotgun_semi_12', 'bow_compound', 'third'],
    ['chainsaw', 'recurve_bow', 'third'],
    ['shotgun_semi_12', 'bow_compound', 'first'],
    ['vz61', 'recurve_bow', 'first'],
  ] as const)('%s, then %s (%s person)', (before, weapon, view) => {
    const alone = settledHold(roomFor(view), weapon)
    const room = roomFor(view)
    settledHold(room, before)
    const after = settledHold(room, weapon)
    expect(after.length).toBe(alone.length)
    const off = Math.max(...after.map((value, index) => Math.abs(value - alone[index]!)))
    expect(off, `${weapon} after ${before}: hands ${(off * 100).toFixed(1)} cm off its own hold`).toBeLessThan(SAME_HOLD)
  }, 300_000)
})
