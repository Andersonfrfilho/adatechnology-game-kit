import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { squatShoulder } from '@adatechnology/game-contracts'
import type { DestructibleSpec } from '@adatechnology/game-contracts'

import type { TestRoom } from '../src'
import { makeRoom } from './helpers'

// A body already down for a thing (owner, 2026-12-10; `REACH_LINGER` of game-player) does not stand up and squat again for the next one near it at a like height: the posture is
// kept and only the hand goes. A thing at another height asks the posture it needs: a table's after a floor's, the body stands up for it. Both views.

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const board = (height: number): DestructibleSpec => ({
  name: 'board',
  parts: [{ id: 'top', material: 'wood_soft', shape: { kind: 'box', size: [0.8, 0.04, 0.4] }, position: [0, height - 0.02, 0], anchored: true }],
  joints: [],
})

type Spot = { readonly at: readonly [number, number, number]; readonly high?: number }

/** A room with a body whose shoulders stand where the avatar's do, and a bottle at each spot (on the floor, or on a board when `high`). */
const roomWith = (spots: readonly Spot[]): TestRoom => {
  const scenery = Object.fromEntries(spots.flatMap((spot, k) => (spot.high ? [[`board${k}`, { spec: board(spot.high), position: [spot.at[0], 0, spot.at[2]] }]] : [])))
  const room = makeRoom({ scenery: { table: null, shelf: null, ...scenery } })
  rooms.push(room)
  const body = new THREE.Group()
  const shoulders = { R: new THREE.Object3D(), L: new THREE.Object3D() }
  shoulders.R.position.set(0.2, 1.3, 0)
  shoulders.L.position.set(-0.2, 1.3, 0)
  body.add(shoulders.R, shoulders.L)
  // a body drawn squatted has its shoulders that much lower (the reach plans from the shoulder as drawn)
  const lower = (): void => void [shoulders.R, shoulders.L].forEach((s) => (s.position.y = 1.3 - squatShoulder(room.avatarState().squat ?? 0, move)[0]))
  room.setAvatar({ root: body, update: lower, hand: () => new THREE.Object3D(), shoulder: (side) => shoulders[side], setView: () => undefined })
  for (const spot of spots) room.spawn('glass_bottle', [spot.at[0], (spot.high ?? 0) + 0.01, spot.at[2]], 0)
  for (let k = 0; k < 30; k++) room.update(1 / 60)
  middles.set(room, room.spawned().map((piece) => new THREE.Box3().setFromObject(piece.root).getCenter(new THREE.Vector3())))
  return room
}

/** Where each thing's middle is, before any is taken (the bag takes it off the list of the room's things). */
const middles = new WeakMap<TestRoom, THREE.Vector3[]>()

const move: [number, number] = [0, 0]

/** The eye looks at a thing from a step back; a body squatted has the eye lower by the squat, so the look is raised by that much to be the same one. */
const aimAt = (room: TestRoom, index: number): void => {
  const middle = middles.get(room)![index]!
  room.look([middle.x, 1.7, middle.z + 0.8], [middle.x, middle.y + squatShoulder(room.avatarState().squat ?? 0, move)[0], middle.z])
}

/** Plays `seconds` of frames, each frame's crouch depth. */
const play = (room: TestRoom, seconds: number, into: number[]): void => {
  for (let k = 0; k < seconds * 60; k++) {
    room.update(1 / 60)
    into.push(room.avatarState().squat ?? 0)
  }
}

/** Takes the first thing and plays on until it is in the hand (the body is at the bottom of its squat then): the crouch each frame. */
const takeFirst = (room: TestRoom, mode: 'first' | 'third'): number[] => {
  aimAt(room, 0)
  expect(room.grab()).toBe(true)
  room.setCameraMode(mode)
  const crouch: number[] = []
  for (let k = 0; k < 600 && room.log.entries({ type: 'grab' }).length === 0; k++) {
    room.update(1 / 60)
    crouch.push(room.avatarState().squat ?? 0)
  }
  expect(room.log.entries({ type: 'grab' })).toHaveLength(1)
  return crouch
}

describe.each(['first', 'third'] as const)('a body that went down for a thing, in %s person', (mode) => {
  it('a second thing on the floor 0.3 m from it is taken from the same crouch: the hips never come up between the two', () => {
    const room = roomWith([{ at: [0, 0, -0.8] }, { at: [0.3, 0, -0.8] }])
    const first = takeFirst(room, mode)
    const down = Math.max(...first)
    expect(down, 'crouched for the first').toBeGreaterThan(0.6)
    // the next click comes a moment after the first is in the hand
    const between: number[] = []
    play(room, 0.3, between)
    expect(room.storeHeld().ok, 'the first goes into the bag').toBe(true)
    // aimed from the eye, as the first was; the view is the camera's alone, the body is the same
    room.setCameraMode('first')
    aimAt(room, 1)
    expect(room.grab()).toBe(true)
    room.setCameraMode(mode)
    for (let k = 0; k < 600 && room.log.entries({ type: 'grab' }).length < 2; k++) {
      room.update(1 / 60)
      between.push(room.avatarState().squat ?? 0)
    }
    expect(room.log.entries({ type: 'grab' }), 'the second is in the hand').toHaveLength(2)
    // the hand goes alone: the body only adjusts by how much deeper or shallower the second is than the first, never stands up between
    const second = between.at(-1)!
    expect(Math.min(...between), 'never up from the crouch between the two takes').toBeGreaterThan(Math.min(down, second) - 0.02)
    expect(Math.min(...between), 'still deep (not a stand-up and a squat again)').toBeGreaterThan(0.6)
    // and then it stands back up, smoothly
    const after: number[] = []
    play(room, 2.5, after)
    for (let k = 1; k < after.length; k++) expect(Math.abs(after[k]! - after[k - 1]!), 'no snap').toBeLessThan(0.08)
    expect(after.at(-1), 'standing again').toBeLessThan(0.01)
  })

  it('a one-hand thing 0.3 m off, clicked with the first still in the right hand, goes to the left hand from the same crouch: one body, one posture', () => {
    const room = roomWith([{ at: [0, 0, -0.8] }, { at: [0.3, 0, -0.8] }])
    const first = takeFirst(room, mode)
    const down = Math.max(...first)
    expect(down, 'crouched for the first').toBeGreaterThan(0.6)
    const between: number[] = []
    play(room, 0.3, between)
    room.setCameraMode('first')
    aimAt(room, 1)
    // the first stays in the hand: the click takes the next with the other one, never putting the first away
    expect(room.grab()).toBe(true)
    room.setCameraMode(mode)
    for (let k = 0; k < 600 && room.log.entries({ type: 'grab' }).length < 2; k++) {
      room.update(1 / 60)
      between.push(room.avatarState().squat ?? 0)
    }
    const grabs = room.log.entries({ type: 'grab' })
    expect(grabs, 'the second is in the other hand').toHaveLength(2)
    expect(grabs[1]?.data, 'by the left hand').toMatchObject({ hand: 'L' })
    expect(room.log.entries({ type: 'drop' }), 'nothing was let go').toEqual([])
    expect(room.handsHeld(), 'the first is still in the right hand, the second in the left').toEqual({ working: 'R', other: 'L' })
    expect(Math.min(...between), 'never up from the crouch between the two takes').toBeGreaterThan(Math.min(down, between.at(-1)!) - 0.02)
    expect(Math.min(...between), 'still deep').toBeGreaterThan(0.6)
  })

  it('a second thing far off the crouch of a first, or after the body walked away, finds it standing: the posture is not held for ever', () => {
    const room = roomWith([{ at: [0, 0, -0.8] }])
    takeFirst(room, mode)
    const after: number[] = []
    play(room, 2.5, after)
    expect(after.at(-1)).toBeLessThan(0.01)
  })

  it('a thing on a table after one on the floor: the body stands up as far as the table needs', () => {
    const room = roomWith([{ at: [0, 0, -0.8] }, { at: [0.3, 0, -0.8], high: 0.78 }])
    const first = takeFirst(room, mode)
    expect(Math.max(...first)).toBeGreaterThan(0.6)
    const rest: number[] = []
    play(room, 0.3, rest)
    // the first goes into the bag: the right hand takes the next (the other hand's reach is another arm's, another number)
    expect(room.storeHeld().ok).toBe(true)
    // aimed from the eye, as the first was; the view is the camera's alone, the body is the same
    room.setCameraMode('first')
    aimAt(room, 1)
    expect(room.grab()).toBe(true)
    room.setCameraMode(mode)
    for (let k = 0; k < 600 && room.log.entries({ type: 'grab' }).length < 2; k++) {
      room.update(1 / 60)
      rest.push(room.avatarState().squat ?? 0)
    }
    expect(room.log.entries({ type: 'grab' }), 'the thing on the table is in the hand').toHaveLength(2)
    expect(rest.at(-1), 'standing for the table').toBeLessThan(0.05)
  })
})
