/**
 * Eating from the other hand (Alt+F, the working hand holding a cup) as the owner saw it (checklist §10.6): a part of the cheese stayed in the left hand and another in the air at
 * the mouth. The other hand's thing was put where the use's pose aims and never seated again in the hand as drawn, so when the arm stopped short of the pose (third person) the
 * cheese hung at the mouth 14 cm from the hand; and it was seated by its origin, not its middle, so the fingers went 1 cm into it. Through the whole use the food rides the hand as
 * drawn: its middle within `middle` of the hand, the hand on it (its nearest finger within `touch`) and no finger more than `depth` into it. Both dominant hands, both views, the real room.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'

import type { Side } from './support/hand-measure'
import { CHEESE, fingerOnThing, fingersOf, firstPersonHandOf, frames, handGroupOf, itemOf, settle, setup } from './support/hand-measure'

const RIDES = { middle: 0.1, touch: 0.004, depth: 0.002 } as const

type Ride = { middle: number; gap: number; depth: number; frames: number }

const eatWithTheOtherHand = (dominant: Side, mode: 'first' | 'third'): Ride => {
  const { room, avatar, arms } = setup([itemOf('cup'), CHEESE], dominant, true)
  room.setCameraMode('first')
  frames(room, 20)
  room.spawn('cup', [0.25, 0, -0.6], 0)
  room.spawn('cheese', [-0.25, 0, -0.6], 0)
  frames(room, 30)
  room.look([0.25, 1.55, 0.3], [0.25, 0.05, -0.6])
  expect(room.grab()).toBe(true)
  frames(room, 120)
  // the body squatted for the cup keeps that posture a moment for a next take (`REACH_LINGER` of game-player): the cheese is aimed from the standing eye, so from a body stood up
  for (let k = 0; k < 120 && (room.avatarState().squat ?? 0) > 0; k++) frames(room, 1)
  room.look([-0.25, 1.55, 0.3], [-0.25, 0.02, -0.6])
  expect(room.grab()).toBe(true)
  frames(room, 120)
  room.setCameraMode(mode)
  room.look([0, 1.55, 0.3], [0, 1.55, -5])
  frames(room, 10)
  const cheese = room.spawned().find((piece) => String(piece.objectId).startsWith('cheese'))!
  const eating: Side = dominant === 'R' ? 'L' : 'R'
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', altKey: true }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF', altKey: true }))
  const ride: Ride = { middle: 0, gap: 0, depth: 0, frames: 0 }
  for (let i = 0; i < 300; i++) {
    frames(room, 1)
    if (!cheese.root.parent || i % 5 !== 0) continue
    const hand = mode === 'first' ? firstPersonHandOf(arms!, eating) : handGroupOf(avatar, eating)
    hand.updateWorldMatrix(true, true)
    const middle = new THREE.Box3().setFromObject(cheese.root).getCenter(new THREE.Vector3())
    const fingers = Object.values(fingersOf(hand)).map((bones) => fingerOnThing(bones, cheese.root))
    ride.middle = Math.max(ride.middle, middle.distanceTo(hand.getWorldPosition(new THREE.Vector3())))
    ride.gap = Math.max(ride.gap, Math.min(...fingers.map((finger) => finger.gap)))
    ride.depth = Math.max(ride.depth, ...fingers.map((finger) => finger.depth))
    ride.frames++
  }
  room.dispose()
  return ride
}

describe('a comida comida com a outra mão vai inteira na mão, do começo ao fim do uso', () => {
  afterEach(settle)
  for (const mode of ['first', 'third'] as const) {
    for (const dominant of ['R', 'L'] as const) {
      it(`${mode}, destra ${dominant}`, () => {
        const ride = eatWithTheOtherHand(dominant, mode)
        console.log(`OUTRA MÃO ${mode} ${dominant}: meio até a mão ${(ride.middle * 100).toFixed(1)} cm, maior folga do dedo mais perto ${(ride.gap * 1000).toFixed(1)} mm, maior entrada ${(ride.depth * 1000).toFixed(1)} mm, ${ride.frames} quadros`)
        expect(ride.frames).toBeGreaterThan(20)
        expect(ride.middle).toBeLessThan(RIDES.middle)
        expect(ride.gap).toBeLessThan(RIDES.touch)
        expect(ride.depth).toBeLessThan(RIDES.depth)
      })
    }
  }
})
