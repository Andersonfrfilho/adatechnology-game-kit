import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ sex: 'male', stature: 1.75, age: 30, build: 1 }))
const poseOf = (angles: Readonly<Record<string, number>>): Float64Array => {
  const pose = pure.createPose(skeleton)
  for (const [name, value] of Object.entries(angles)) {
    const [joint, axis] = name.split('.') as [string, string]
    pose[pure.poseSlot(skeleton, joint, axis)] = value
  }
  return pose
}

describe('a blow thrown short', () => {
  it('is its clip with room, short with none, and goes from one to the other with no step', () => {
    expect(pure.shortShareOf(1)).toBe(0)
    expect(pure.shortShareOf(0.3)).toBe(1)
    expect(pure.shortForceOf(1)).toBe(1)
    expect(pure.shortForceOf(0)).toBeCloseTo(pure.CLOSE_STRIKE_DEFAULTS.shortForce)
    for (let room = 0; room < 1.2; room += 0.01) {
      expect(pure.shortShareOf(room) - pure.shortShareOf(room + 0.01)).toBeGreaterThanOrEqual(0)
      expect(pure.shortShareOf(room) - pure.shortShareOf(room + 0.01)).toBeLessThan(0.07)
      expect(pure.shortForceOf(room + 0.01) - pure.shortForceOf(room)).toBeLessThan(0.01)
    }
  })
})

describe('the clearance of the arms', () => {
  const straight = poseOf({ 'shoulderL.flexion': 90, 'elbowL.flexion': 10 })
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), posed)
  const other = (z: number): pure.ClearanceBody => ({ skeleton, posed, x: 0.15, y: 0, z, yaw: Math.PI, arms: false })
  const depthOf = (pose: Float64Array, body: pure.ClearanceBody): number => {
    const mine = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, mine)
    const shell = pure.interaction.bodyShellOf(skeleton)
    return Math.max(...['elbowL', 'wristL', 'middleMCPL', 'indexDIPL'].map((id) => {
      const j = skeleton.index.get(id)! * 3
      return pure.interaction.depthIn(shell, body.posed, body.x - mine.position[j]!, mine.position[j + 1]!, body.z - mine.position[j + 2]!, { torso: true, head: true }, 0)
    }))
  }

  it('bends an arm asked through a body until it is out of it', () => {
    const body = other(0.5)
    const pose = straight.slice()
    expect(depthOf(pose, body)).toBeGreaterThan(0.02)
    const clearance = pure.createArmClearance(skeleton)
    for (let frame = 0; frame < 6; frame++) {
      pose.set(straight)
      clearance.clear(pose, true, { x: 0, z: 0, yaw: 0 }, [body], 1, 'L', 1 / 60)
    }
    expect(depthOf(pose, body)).toBeLessThan(0.005)
    expect(pose[pure.poseSlot(skeleton, 'elbowL', 'flexion')]!).toBeGreaterThan(40)
  })

  it('leaves an arm that enters nothing as it was', () => {
    const pose = straight.slice()
    expect(pure.createArmClearance(skeleton).clear(pose, true, { x: 0, z: 0, yaw: 0 }, [other(1.4)], 1, 'L', 1 / 60)).toBe(0)
    expect([...pose]).toEqual([...straight])
  })
})
