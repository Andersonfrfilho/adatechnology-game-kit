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

  it.each([60, 30])('no hand leaps, whatever the arm is drawn back and folded for: one speed at %i frames a second', (fps) => {
    // a body that is there from one frame to the next, and then is not
    const clearance = pure.createArmClearance(skeleton)
    const pose = straight.slice()
    const at = { x: 0, z: 0, yaw: 0 }
    clearance.clear(pose, true, at, [], 0, 'L', 1 / fps)
    let last = clearance.knuckleOf('L').slice()
    let fastest = 0
    let held = false
    for (let frame = 0; frame < 2 * fps; frame++) {
      pose.set(straight)
      clearance.clear(pose, true, at, [other(0.4)], frame < fps ? 1 : 0, 'L', 1 / fps)
      const now = clearance.knuckleOf('L').slice()
      fastest = Math.max(fastest, Math.hypot(...[0, 1, 2].map((c) => now[c]! - last[c]!)) * fps)
      last = now
      if (frame === fps - 1) {
        expect(depthOf(pose, other(0.4))).toBeLessThan(0.005)
        held = clearance.holding
      }
    }
    expect(fastest).toBeLessThanOrEqual(pure.CLOSE_STRIKE_DEFAULTS.handSpeed + 1e-6)
    // held while it was there, and let go after
    expect(held).toBe(true)
    expect(clearance.holding).toBe(false)
    expect(pose[pure.poseSlot(skeleton, 'elbowL', 'flexion')]!).toBeCloseTo(10, 6)
  })

  it('leaves an arm that enters nothing as it was', () => {
    const pose = straight.slice()
    expect(pure.createArmClearance(skeleton).clear(pose, true, { x: 0, z: 0, yaw: 0 }, [other(1.4)], 1, 'L', 1 / 60)).toBe(0)
    expect([...pose]).toEqual([...straight])
  })
})

describe('the second hand of a shove at somebody whose arms are before the chest', () => {
  // both arms of the player ahead, the forearms of the other across the way of the left one
  const ahead = poseOf({ 'shoulderL.flexion': 70, 'elbowL.flexion': 20, 'shoulderR.flexion': 70, 'elbowR.flexion': 20 })
  const crossed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, poseOf({ 'shoulderL.flexion': 60, 'elbowL.flexion': 100, 'shoulderR.flexion': 60, 'elbowR.flexion': 100 }), crossed, true)
  const them: pure.ClearanceBody = { skeleton, posed: crossed, x: 0, y: 0, z: 0.85, yaw: Math.PI, arms: true }
  const mine = pure.createPosedSkeleton(skeleton)
  const inArms = (pose: Float64Array): number => {
    pure.poseSkeleton(skeleton, pose, mine, true)
    return Math.max(...['wristL', 'indexMCPL', 'middleMCPL', 'littleMCPL', 'indexDIPL', 'middleDIPL'].map((id) => {
      const j = skeleton.index.get(id)! * 3
      return pure.interaction.depthIn(pure.interaction.bodyShellOf(skeleton), crossed, them.x - mine.position[j]!, mine.position[j + 1]!, them.z - mine.position[j + 2]!, { arms: true }, 0)
    }))
  }

  it.each([30, 60, 120])('presses on them no deeper than the arm gives, and is taken out little by little once the shove is over (%i fps)', (fps) => {
    const clearance = pure.createArmClearance(skeleton)
    const pose = ahead.slice()
    const at = { x: 0, z: 0, yaw: 0 }
    const go = (both: boolean, contactIn?: number): Float64Array => {
      pose.set(ahead)
      clearance.clear(pose, true, at, [them], 1, 'R', 1 / fps, contactIn, both)
      return clearance.knuckleOf('L').slice()
    }
    expect(inArms(ahead)).toBeGreaterThan(0)
    let last = go(true, 0.3)
    for (let frame = 1; frame <= 0.3 * fps; frame++) last = go(true, 0.3 - frame / fps)
    expect(inArms(pose)).toBeGreaterThan(0)
    expect(inArms(pose)).toBeLessThanOrEqual(0.035)
    const pressed = last
    let fastest = 0
    for (let frame = 0; frame < fps; frame++) {
      const now = go(false)
      fastest = Math.max(fastest, Math.hypot(...[0, 1, 2].map((c) => now[c]! - last[c]!)) * fps)
      last = now
    }
    // out of them in the end, and never at the ceiling of the hand's speed
    expect(inArms(pose)).toBe(0)
    expect(Math.hypot(...[0, 1, 2].map((c) => last[c]! - pressed[c]!))).toBeGreaterThan(0.05)
    expect(fastest).toBeLessThan(pure.CLOSE_STRIKE_DEFAULTS.handSpeed / 2)
  })
})

describe('two blows in a row with the same hand', () => {
  it('the fist goes from the place of the first to the place of the second, it is not there at once', () => {
    const posed = pure.createPosedSkeleton(skeleton)
    const straight = poseOf({ 'shoulderL.flexion': 80, 'elbowL.flexion': 40 })
    pure.poseSkeleton(skeleton, straight, posed, true)
    const at = (id: string): Float64Array => posed.position.slice(skeleton.index.get(id)! * 3, skeleton.index.get(id)! * 3 + 3)
    const knuckle = at('middleMCPL')
    const fist: pure.StrikeFist = { hand: 'L', guard: [knuckle[0]!, knuckle[1]!, knuckle[2]! - 0.3], knuckle, shoulder: at('shoulderL') }
    const face = [knuckle[0]!, knuckle[1]! + 0.12, knuckle[2]!]
    const belly = [knuckle[0]!, knuckle[1]! - 0.3, knuckle[2]!]
    const arms = pure.createFightArms(skeleton)
    const throwAt = (aim: readonly number[], weight: number): Float64Array => {
      arms.aim(straight.slice(), true, aim, weight, 1, 1 / 60)
      return arms.knuckle.slice()
    }
    arms.begin(fist)
    let last = throwAt(face, 1)
    arms.begin(fist)
    // the second is thrown from the first one's contact, the clip's weight nearly all there (`along` 1)
    let most = 0
    for (let frame = 0; frame <= 10; frame++) {
      const now = throwAt(belly, 0.8 + 0.02 * frame)
      most = Math.max(most, Math.hypot(...[0, 1, 2].map((c) => now[c]! - last[c]!)))
      last = now
    }
    expect(most).toBeLessThan(0.08)
    expect(Math.hypot(...[0, 1, 2].map((c) => last[c]! - belly[c]!))).toBeLessThan(0.01)
  })
})
