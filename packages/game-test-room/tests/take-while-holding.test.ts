import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'

import type { TestRoom } from '../src'
import { makeRoom } from './helpers'

// A click on another thing with a thing in the hand (owner, 2026-12-10): one the other hand can take goes to the other hand (the first stays where it is); one it cannot (the other
// hand busy, or the first in both hands) goes to the working hand, and what that hand held goes into the bag, or is let go with the bag full. Never a thing let fall for nothing.

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const roomWith = (spots: readonly (readonly [string, number])[]): TestRoom => {
  const room = makeRoom({ scenery: { table: null, shelf: null } })
  rooms.push(room)
  const body = new THREE.Group()
  const shoulders = { R: new THREE.Object3D(), L: new THREE.Object3D() }
  shoulders.R.position.set(0.2, 1.3, 0)
  shoulders.L.position.set(-0.2, 1.3, 0)
  body.add(shoulders.R, shoulders.L)
  room.setAvatar({ root: body, update: () => undefined, hand: () => new THREE.Object3D(), shoulder: (side) => shoulders[side], setView: () => undefined })
  for (const [id, x] of spots) room.spawn(id, [x, 0.01, -0.7], 0)
  for (let k = 0; k < 40; k++) room.update(1 / 60)
  return room
}

const settle = (room: TestRoom, seconds = 3): void => {
  for (let k = 0; k < seconds * 60; k++) room.update(1 / 60)
}

describe('a click on another thing with one in the hand', () => {
  it('a one-hand thing (a bottle with water) goes to the other hand, the first stays in its hand', () => {
    const room = roomWith([['glass_bottle', -0.15], ['glass_bottle', 0.15]])
    const [a, b] = room.spawned().map((piece) => piece.objectId)
    room.look([-0.15, 1.7, 0.1], [-0.15, 0.1, -0.7])
    expect(room.grab()).toBe(true)
    settle(room)
    room.look([0.15, 1.7, 0.1], [0.15, 0.1, -0.7])
    expect(room.grab()).toBe(true)
    settle(room)
    expect(room.handsHeld()).toEqual({ working: 'R', other: 'L' })
    expect(room.log.entries({ type: 'drop' })).toEqual([])
    expect([a, b].every((id) => room.log.entries({ type: 'grab' }).some((entry) => entry.objectId === id))).toBe(true)
  })

  it('a thing the hands are full for goes to the working hand, what it held into the bag, never dropped', () => {
    const room = roomWith([['glass_bottle', -0.3], ['glass_bottle', 0], ['glass_bottle', 0.3]])
    for (const x of [-0.3, 0]) {
      room.look([x, 1.7, 0.1], [x, 0.1, -0.7])
      expect(room.grab()).toBe(true)
      settle(room)
    }
    expect(room.handsHeld()).toEqual({ working: 'R', other: 'L' })
    room.look([0.3, 1.7, 0.1], [0.3, 0.1, -0.7])
    expect(room.grab()).toBe(true)
    settle(room)
    expect(room.log.entries({ type: 'drop' }), 'nothing let fall').toEqual([])
    expect(room.handsHeld().working, 'the new one is in the working hand').toBe('R')
    expect(room.log.entries({ type: 'grab' })).toHaveLength(3)
  })
})
