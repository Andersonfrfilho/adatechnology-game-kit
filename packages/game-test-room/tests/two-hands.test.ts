import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import type { RoomAvatar } from '../src'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'

/** A body with shoulders and hands: the room's gestures play a hand. */
const bodyWithArms = (): RoomAvatar => {
  const root = new THREE.Group()
  const shoulders = { R: new THREE.Object3D(), L: new THREE.Object3D() }
  shoulders.R.position.set(0.2, 1.45, 0)
  shoulders.L.position.set(-0.2, 1.45, 0)
  root.add(shoulders.R, shoulders.L)
  return { root, update: () => undefined, hand: (side = 'R') => shoulders[side === 'L' ? 'L' : 'R'], shoulder: (side) => shoulders[side] }
}

/** Two cups on the floor before the player, a cup taken in the working hand: the room ready for the second. */
const twoCups = (body: boolean) => {
  const room = makeRoom({ catalog: demoItems('en'), scenery: { table: null, shelf: null } })
  if (body) room.setAvatar(bodyWithArms())
  const first = room.spawn('coffee_cup', [0.25, 0, -0.9], 0)
  const second = room.spawn('coffee_cup', [-0.25, 0, -0.9], 0)
  for (let k = 0; k < 30; k++) room.update(1 / 60)
  room.look([0.25, 1.0, 0], [0.25, 0.05, -0.9])
  expect(room.grab()).toBe(true)
  for (let k = 0; k < 120; k++) room.update(1 / 60)
  expect(room.log.entries({ type: 'grab' })).toHaveLength(1)
  room.look([-0.25, 1.0, 0], [-0.25, 0.05, -0.9])
  return { room, first, second }
}

describe('two hands (CLAUDE.md §5, §18): a thing in each hand', () => {
  it('with a cup in the working hand, E takes the second with the other hand, and the first stays held', () => {
    const { room, second } = twoCups(true)
    expect(room.grab()).toBe(true)
    // the hand goes to it first: not held when E is pressed
    expect(room.log.entries({ type: 'grab' })).toHaveLength(1)
    for (let k = 0; k < 120; k++) room.update(1 / 60)
    const grabs = room.log.entries({ type: 'grab' })
    expect(grabs).toHaveLength(2)
    expect(grabs[1]?.objectId).toBe(second.objectId)
    expect(grabs[1]?.data).toMatchObject({ hand: 'L' })
    expect(room.log.entries({ type: 'drop' })).toEqual([])
  })

  it('G throws the thing of the hand that aims (the working one) first, then the other', () => {
    const { room, first, second } = twoCups(false)
    expect(room.grab()).toBe(true)
    for (let k = 0; k < 10; k++) room.update(1 / 60)
    expect(room.throwHeld()).toBe(true)
    expect(room.throwHeld()).toBe(true)
    expect(room.throwHeld()).toBe(false)
    expect(room.log.entries({ type: 'throw' }).map((e) => e.objectId)).toEqual([first.objectId, second.objectId])
  })

  it('both hands full (a cup in each): another E lets the working hand\'s go, as before, and the other keeps its own', () => {
    const { room } = twoCups(false)
    room.grab()
    for (let k = 0; k < 10; k++) room.update(1 / 60)
    room.spawn('coffee_cup', [0, 0, -0.9], 0)
    room.look([0, 1.0, 0], [0, 0.05, -0.9])
    expect(room.grab()).toBe(true)
    expect(room.log.entries({ type: 'drop' })).toHaveLength(1)
    expect(room.throwHeld()).toBe(true)
  })
})
