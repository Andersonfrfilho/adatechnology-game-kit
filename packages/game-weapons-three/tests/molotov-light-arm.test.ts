import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { ARM_JOINT_LIMITS, elbowFlexionOf, wristAnglesOf, wristReachOf } from '@adatechnology/game-characters-three'

import { GROWN, setupRoom } from './support/arm-joints'
import type { Camera } from './support/arm-joints'

// Lighting a molotov by hand (the bottle in the right hand, the lighter in the left, its flame under the rag): the free arm brings the fist to the rag in each camera, and its
// wrist and elbow stay inside what a human arm does. The fist faced straight ahead bent the wrist to its limit (owner, 2026-12-11: the arm was crooked).
const DEGREES = 180 / Math.PI

afterEach(() => {
  document.body.replaceChildren()
})

const worstOf = (camera: Camera): { reach: number; elbow: number; palm: number } => {
  const { room, sample } = setupRoom(camera, GROWN)
  room.setTool('molotov')
  for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
  room.use(0.9)
  const worst = { reach: 0, elbow: 0, palm: 0 }
  for (let frame = 0; frame < 14; frame++) {
    room.update(1 / 60)
    const target = room.handState().targets?.L
    const joints = sample('L')
    // watched once the hand has got to the rag (the first frames blend from where it was) and while the flame is held there (the frames after take it back down)
    if (!target || !joints || frame < 9) continue
    const angles = wristAnglesOf(THREE, { forearm: joints.wrist.clone().sub(joints.elbow), hand: joints.hand, side: 'L' })
    worst.reach = Math.max(worst.reach, wristReachOf(angles))
    worst.elbow = Math.max(worst.elbow, elbowFlexionOf(joints.shoulder, joints.elbow, joints.wrist) * DEGREES)
    worst.palm = Math.max(worst.palm, joints.palm.distanceTo(new THREE.Vector3(...target.position)))
  }
  return worst
}

describe('the hand that lights the molotov with the lighter', () => {
  it.each(['first', 'third'] as const)('%s person: the wrist stays inside its range, the elbow inside its own, the palm on the rag', (camera) => {
    const worst = worstOf(camera)
    expect(worst.reach, 'the wrist is bent past what it can, the arm is crooked').toBeLessThan(0.95)
    expect(worst.elbow).toBeLessThanOrEqual(ARM_JOINT_LIMITS.elbowFlexion * DEGREES + 0.1)
    expect(worst.palm, 'the palm is off where the rag is').toBeLessThan(0.02)
  }, 60000)
})
