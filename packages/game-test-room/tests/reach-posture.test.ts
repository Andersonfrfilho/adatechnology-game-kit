import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { DestructibleSpec } from '@adatechnology/game-contracts'
import { HANDS_TIMING, REACH_LINGER, REACH_POSTURE_SECONDS } from '@adatechnology/game-player'

import type { TestRoom } from '../src'
import { makeRoom } from './helpers'

// A thing taken by the hand (owner, 2026-12-08; CLAUDE.md §17: the same reach as every gesture, `planReach` of game-player): the body crouches as deep as the thing is low and
// stands back up at its own pace after, rises on its toes for one high on a shelf, and does not take one out of reach (the player is told why), in either view.

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** A board to set a thing on, its top `height` metres over the floor. */
const board = (height: number): DestructibleSpec => ({
  name: 'board',
  parts: [{ id: 'top', material: 'wood_soft', shape: { kind: 'box', size: [0.8, 0.04, 0.4] }, position: [0, height - 0.02, 0], anchored: true }],
  joints: [],
})

/** A room with a body whose shoulders stand where the avatar's do (1.3 m), and a bottle on the floor or on a board at `height`, 0.8 m before the player. */
const roomWith = (mode: 'first' | 'third', height: number): TestRoom => {
  const room = makeRoom({ scenery: { table: null, shelf: null, ...(height > 0 ? { board: { spec: board(height), position: [0, 0, -0.8] } } : {}) } })
  rooms.push(room)
  const body = new THREE.Group()
  const shoulders = { R: new THREE.Object3D(), L: new THREE.Object3D() }
  shoulders.R.position.set(0.2, 1.3, 0)
  shoulders.L.position.set(-0.2, 1.3, 0)
  body.add(shoulders.R, shoulders.L)
  room.setAvatar({ root: body, update: () => undefined, hand: () => new THREE.Object3D(), shoulder: (side) => shoulders[side], setView: () => undefined })
  room.spawn('glass_bottle', [0, height + 0.01, -0.8], 0)
  for (let k = 0; k < 30; k++) room.update(1 / 60)
  const middle = new THREE.Box3().setFromObject(room.spawned()[0]!.root).getCenter(new THREE.Vector3())
  // from a step back, so the eye sees over the board's edge to a thing set high
  room.look([0, 1.7, height > 1.7 ? 1 : 0], [middle.x, middle.y, middle.z])
  return room
}

/** Takes the bottle (aimed in the eye's view, the crosshair of the shoulder's is off it) and plays on in `mode`: each frame's crouch depth and rise. */
const take = (room: TestRoom, mode: 'first' | 'third'): { taken: boolean; crouch: number[]; rise: number[] } => {
  const taken = room.grab()
  room.setCameraMode(mode)
  const crouch: number[] = []
  const rise: number[] = []
  const frame = (): void => {
    room.update(1 / 60)
    crouch.push(room.avatarState().squat ?? 0)
    rise.push(room.avatarState().rise ?? 0)
  }
  // the take until the hand has it (a refused one is watched for as long as a take lasts), then the lift, the body's wait in its posture (`REACH_LINGER`) and its stand-up (a tiptoe's 0.1 m eases all along, twice the crouch's time): no frame to
  // spare past that, so a slow rise still fails the last check
  for (let k = 0; k < (taken ? 600 : 150) && !(taken && room.log.entries({ type: 'grab' }).length > 0); k++) frame()
  if (taken) for (let k = 0; k < Math.ceil((HANDS_TIMING.lift + REACH_LINGER.seconds + REACH_POSTURE_SECONDS.up * 2) * 60); k++) frame()
  return { taken, crouch, rise }
}

describe.each(['first', 'third'] as const)('the body reaches for a thing it takes, in %s person', (mode) => {
  it('off the floor: down to a deep crouch, and back up smoothly to standing', () => {
    const { taken, crouch } = take(roomWith(mode, 0), mode)
    expect(taken).toBe(true)
    expect(Math.max(...crouch), 'crouched for it (a bottle a hand high off the floor)').toBeGreaterThan(0.6)
    for (let k = 1; k < crouch.length; k++) expect(Math.abs(crouch[k]! - crouch[k - 1]!), 'no snap').toBeLessThan(0.08)
    expect(crouch.at(-1), 'standing again').toBeLessThan(0.01)
  })

  it('off a table: no crouch', () => {
    const { taken, crouch } = take(roomWith(mode, 0.78), mode)
    expect(taken).toBe(true)
    expect(Math.max(...crouch)).toBe(0)
  })

  it('a thing 1.9 m up (a bottle on a board at 1.75 m): up on its toes', () => {
    const { taken, rise } = take(roomWith(mode, 1.75), mode)
    expect(taken).toBe(true)
    expect(Math.max(...rise)).toBeGreaterThan(0.05)
    expect(rise.at(-1)).toBeLessThan(0.01)
  })

  it('off a shelf at 2.4 m: not taken, and the player is told it is too high', () => {
    const room = roomWith(mode, 2.4)
    const { taken, crouch, rise } = take(room, mode)
    expect(taken).toBe(false)
    expect(Math.max(...crouch, ...rise)).toBe(0)
    expect(room.log.entries({ type: 'hands_refused' }).at(-1)?.text).toBe('Too high to reach')
  })
})
