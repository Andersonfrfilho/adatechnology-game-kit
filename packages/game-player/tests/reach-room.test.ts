import { describe, expect, it } from 'vitest'

import { createReachBody, planReach, reachStandOff } from '../src/reach'
import { bodyClear, standWithRoom } from '../src/reach-room'
import type { ReachRoom } from '../src/reach-room'

/** A wall whose face is at z = `face`, filling everything past it (-z). */
const wallAt = (face: number): ReachRoom => ({ solidAt: (at, radius) => at[2] - radius < face })
/** A box round the point: walls on every side, `half` metres off it. */
const boxedIn = (half: number): ReachRoom => ({ solidAt: (at, radius) => Math.abs(at[0]) + radius > half || Math.abs(at[2] + 1) + radius > half })

const SHOULDER_Y = 1.45
const HIP_Y = SHOULDER_Y - 0.506
/** An arrow on the floor, a step ahead, and the body's plan for it. */
const ARROW: readonly [number, number, number] = [0.2, 0.03, -1]
const PLAN = planReach({ shoulder: [0.2, SHOULDER_Y, 0], at: ARROW })
const STAND_OFF = reachStandOff(SHOULDER_Y, ARROW[1])

describe('the room a reach leaves the body (owner, 2026-12-08: the squat over an arrow at the foot of a wall took the head into it)', () => {
  it('a thing on the open floor: the plain stand, straight at it', () => {
    const stand = standWithRoom({ room: wallAt(-50), at: ARROW, shoulder: [0.2, SHOULDER_Y, 0], from: { x: 0, z: 0, yaw: 0 }, standOff: STAND_OFF, crouch: PLAN.crouch, arm: 0.57 })
    expect(stand).toBeNull()
  })

  it('a thing at the foot of a wall: another stand, with the body clear of the wall all the way down', () => {
    const room = wallAt(-1.14)
    const stand = standWithRoom({ room, at: ARROW, shoulder: [0.2, SHOULDER_Y, 0], from: { x: 0, z: 0, yaw: 0 }, standOff: STAND_OFF, crouch: PLAN.crouch, arm: 0.57 })
    if (stand === null || stand === 'none') throw new Error(`no other stand: ${String(stand)}`)
    for (const crouch of [0, 0.25, 0.5, 0.75, 1]) expect(bodyClear(room, stand, HIP_Y, crouch)).toBe(true)
  })

  it('a book low in a case (the point a hand deep inside its front): the body kneels at the front and the arm goes in, never refused for room', () => {
    // a case whose front face is at z = -0.8, 1.7 m tall, and the book 0.1 m inside it, low on a shelf
    const room: ReachRoom = { solidAt: (at, radius) => at[2] - radius < -0.8 && at[1] - radius < 1.7 }
    for (const height of [0.55, 0.8, 1.1]) {
      const body = createReachBody({ at: () => [0, 0], moveBy: () => undefined, face: () => undefined, yaw: () => 0, room: () => room })
      const plan = body.plan([0.2, SHOULDER_Y, 0], [0.2, height, -0.9])
      expect(plan.reason, `the book at ${height} m`).toBeNull()
      expect(plan.ok).toBe(true)
    }
  })

  it('no stand anywhere leaves room: the reach is refused, and why', () => {
    const body = createReachBody({ at: () => [0, 0], moveBy: () => undefined, face: () => undefined, yaw: () => 0, room: () => boxedIn(0.3) })
    const plan = body.plan([0.2, SHOULDER_Y, 0], [0, 0.03, -1])
    expect(plan.ok).toBe(false)
    expect(plan.reason).toBe('no_room')
  })
})
