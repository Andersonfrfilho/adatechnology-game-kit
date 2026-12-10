import { describe, expect, it } from 'vitest'
import { squatShoulder } from '@adatechnology/game-contracts'
import type { Vec3 } from '@adatechnology/game-contracts'

import { createGestureHands } from '../src/gesture-hands'
import { REACH, REACH_LINGER, REACH_POSTURE_SECONDS, createReachBody, createReachPosture, planReach } from '../src/reach'

// One rule for every hand interaction (owner, 2026-12-08; CLAUDE.md §17): the body steps up to a far point, crouches as deep as a low one needs (nothing at table height, a
// bend at the knee, a full squat at the floor), rises on its toes for a high one, and refuses one above what the arm reaches on tiptoe; it stands back up at its own pace.

/** The shoulder of the body standing (the avatar of game-characters-three: a body about 1.55 m tall). */
const SHOULDER_Y = 1.3
/** The working shoulder 0.45 m back from the point (the body steps up to it). */
const planAt = (height: number) => planReach({ shoulder: [0.2, SHOULDER_Y, 0], at: [0.2, height, -0.45] })

describe('the body for a point: crouch, tiptoe or out of reach', () => {
  it('no squat at table height, a bend at the knee, the deepest squat at the floor', () => {
    expect(planAt(0.9)).toMatchObject({ ok: true, reason: null, crouch: 0, rise: 0 })
    const knee = planAt(0.4)
    expect(knee.crouch).toBeGreaterThan(0.4)
    expect(knee.crouch).toBeLessThan(0.75)
    expect(planAt(0).crouch).toBeGreaterThan(0.85)
  })

  it('a thing 1.9 m up is reached on tiptoe, one at 2.4 m is out of reach', () => {
    expect(planAt(1.9)).toMatchObject({ ok: true, reason: null, crouch: 0, rise: REACH.tiptoe })
    expect(planAt(1.7)).toMatchObject({ ok: true, reason: null, crouch: 0, rise: 0 })
    expect(planAt(2.4)).toMatchObject({ ok: false, reason: 'too_high', crouch: 0, rise: 0 })
  })
})

/** A body whose shoulder goes down and forward as it squats (`squatShoulder`, what the avatar draws) and up as it rises, facing -z, its hand at rest by the chest. */
function bodyAt(start: [number, number] = [0, 0]) {
  const feet: [number, number] = [...start]
  const postures: { crouch: number; rise: number }[] = []
  const now = { crouch: 0, rise: 0 }
  const hands = createGestureHands({
    shoulder: (hand) => [feet[0] + (hand === 'R' ? 0.2 : -0.2), SHOULDER_Y - squatShoulder(now.crouch)[0] + now.rise, feet[1] - squatShoulder(now.crouch)[1]],
    restOf: () => ({ position: [feet[0] + 0.2, 1.1, feet[1] - 0.3], quaternion: [0, 0, 0, 1] }),
    holding: () => ({ R: false, L: true }),
    yaw: () => 0,
    body: {
      at: () => feet,
      moveBy: (dx, dz) => ((feet[0] += dx), (feet[1] += dz)),
      face: () => undefined,
      posture: (crouch, rise) => {
        now.crouch = crouch
        now.rise = rise
        postures.push({ crouch, rise })
      },
    },
  })
  return { hands, feet, postures }
}

const distance = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)

/** Plays a take at `point` to the end; the nearest the hand got and the posture at the moment it acted. */
function play(point: Vec3, start?: [number, number]) {
  const body = bodyAt(start)
  let acted: { crouch: number; rise: number } | null = null
  const started = body.hands.start({ gesture: 'pick_up', at: () => point, onAct: () => void (acted = body.postures.at(-1) ?? { crouch: 0, rise: 0 }) })
  let nearest = Infinity
  for (let k = 0; k < 600 && body.hands.busy; k++) {
    body.hands.step(1 / 60)
    const hand = body.hands.targets(null)?.R?.position
    if (hand) nearest = Math.min(nearest, distance(hand, point))
  }
  for (let k = 0; k < 120; k++) body.hands.step(1 / 60)
  return { ...body, started, nearest, acted: acted as { crouch: number; rise: number } | null }
}

describe('every hand interaction reaches through the body', () => {
  it('the hand gets to things on the floor, at the knee and on a table (within 3 cm), with the squat each needs', () => {
    const floor = play([0.2, 0, -0.5])
    const knee = play([0.2, 0.4, -0.5])
    const table = play([0.2, 0.9, -0.5])
    for (const [name, run] of [['floor', floor], ['knee', knee], ['table', table]] as const) {
      expect(run.started.ok, name).toBe(true)
      expect(run.nearest, `${name}: the hand gets there`).toBeLessThan(0.03)
    }
    expect(floor.acted!.crouch, 'down on its heels for the floor').toBeGreaterThan(0.85)
    expect(knee.acted!.crouch, 'a bend for the knee').toBeGreaterThan(0.4)
    expect(knee.acted!.crouch).toBeLessThan(0.75)
    expect(table.postures.every((posture) => posture.crouch === 0), 'no crouch for the table').toBe(true)
  })

  it('a thing 1.9 m up: up on its toes; one at 2.4 m: refused, too high, and nothing is worked', () => {
    const shelf = play([0.2, 1.9, -0.5])
    expect(shelf.acted!.rise).toBeCloseTo(REACH.tiptoe, 5)
    expect(shelf.nearest).toBeLessThan(0.03)
    expect(shelf.postures.at(-1), 'down off its toes after').toEqual({ crouch: 0, rise: 0 })
    const high = play([0.2, 2.4, -0.5])
    expect(high.started).toEqual({ ok: false, reason: 'too_high' })
    expect(high.acted).toBeNull()
  })

  it('a drawer 1.5 m away: the body steps up to it first', () => {
    const drawer = play([0.2, 0.6, -1.5])
    expect(drawer.feet[1], 'it walked up to the drawer').toBeLessThan(-0.9)
    expect(drawer.nearest).toBeLessThan(0.03)
    expect(drawer.acted).not.toBeNull()
  })

  it('after a low take the body stands back up in a phase of its own, smoothly, to the standing stance', () => {
    const floor = play([0.2, 0, -0.5])
    const crouches = floor.postures.map((posture) => posture.crouch)
    const deepest = crouches.indexOf(Math.max(...crouches))
    const up = crouches.slice(deepest)
    const fastest = 1 / REACH_POSTURE_SECONDS.up / 60
    for (let k = 1; k < up.length; k++) {
      expect(up[k]!, 'it only goes up').toBeLessThanOrEqual(up[k - 1]!)
      expect(up[k - 1]! - up[k]!, 'never a snap').toBeLessThanOrEqual(fastest + 1e-9)
    }
    expect(up.length / 60, 'the stand-up takes the time a body takes').toBeGreaterThanOrEqual(REACH_POSTURE_SECONDS.up * 0.9)
    expect(up.at(-1), 'standing again').toBe(0)
  })
})

describe('the posture eases at a body pace', () => {
  it('goes down and comes back with no jump, and settles', () => {
    const posture = createReachPosture()
    posture.aim({ ok: true, reason: null, crouch: 1, rise: 0 }, 1)
    let last = 0
    for (let k = 0; k < 60; k++) {
      posture.step(1 / 60)
      expect(posture.crouch - last).toBeLessThanOrEqual(1 / REACH_POSTURE_SECONDS.down / 60 + 1e-9)
      last = posture.crouch
    }
    expect(posture.settled).toBe(true)
    posture.aim(null, 0)
    for (let k = 0; k < 60; k++) posture.step(1 / 60)
    expect(posture.crouch).toBe(0)
  })
})

describe('a body that went down keeps the posture for the next reach', () => {
  const shoulder: [number, number, number] = [0, 1.3, 0]
  const settle = (body: ReturnType<typeof createReachBody>, seconds: number): void => {
    for (let k = 0; k < seconds * 60; k++) body.step(1 / 60)
  }
  it('stays down for REACH_LINGER after the reach, then stands; a reach in that time goes on from the posture, never up between', () => {
    const body = createReachBody(undefined)
    expect(body.plan(shoulder, [0, 0, -0.4]).crouch).toBeGreaterThan(0.6)
    body.aim(1)
    settle(body, 1)
    const down = body.crouch
    body.release()
    settle(body, REACH_LINGER.seconds * 0.9)
    expect(body.crouch, 'not stood up yet').toBe(down)
    expect(body.plan(shoulder, [0.3, 0, -0.4]).ok).toBe(true)
    for (let k = 0; k < 120; k++) {
      body.aim(0)
      body.step(1 / 60)
      expect(body.crouch).toBeGreaterThanOrEqual(down - 1e-9)
    }
    body.release()
    settle(body, REACH_LINGER.seconds + REACH_POSTURE_SECONDS.up + 0.1)
    expect(body.crouch, 'stood up in the end').toBe(0)
  })

  it('only a squat is held: a body up on its toes comes down off them at once', () => {
    const body = createReachBody(undefined)
    expect(body.plan(shoulder, [0, shoulder[1] + REACH.arm + REACH.tiptoe * 0.5, 0]).rise).toBeGreaterThan(0)
    body.aim(1)
    settle(body, 1)
    const up = body.rise
    body.release()
    settle(body, REACH_LINGER.seconds * 0.5)
    expect(body.rise, 'coming down off its toes, not held there for REACH_LINGER').toBeLessThan(up * 0.5)
  })

  it('a reach from a body already standing up after the hold ends standing, never back in the half squat it passed through', () => {
    const body = createReachBody(undefined)
    body.plan(shoulder, [0, 0, -0.4])
    body.aim(1)
    settle(body, 1)
    body.release()
    settle(body, REACH_LINGER.seconds + REACH_POSTURE_SECONDS.up * 0.4)
    expect(body.crouch, 'part way up').toBeGreaterThan(0.01)
    expect(body.plan(shoulder, [0.3, 0, -0.4]).ok).toBe(true)
    body.aim(1)
    settle(body, 1)
    body.aim(0)
    settle(body, REACH_POSTURE_SECONDS.up + 0.1)
    expect(body.crouch, 'standing at the end of the reach').toBe(0)
  })
})
