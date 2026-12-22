import { describe, expect, it } from 'vitest'

import { FREE_WALK, createFreeWalk, createRecenter, dampStep, headingOf, turnsBody, wishAngleOf, wrapAngle } from '../src/skeleton/free-walk'

const DEG = Math.PI / 180
const FRAME = 1 / 60

describe('free walk in the third person (owner, 2026-12-20)', () => {
  it('turns the wished direction into an angle from the view and a heading', () => {
    expect(wishAngleOf(0, 0)).toBeNull()
    expect(wishAngleOf(1, 0)).toBeCloseTo(0, 9)
    expect(Math.abs(wishAngleOf(-1, 0)!)).toBeCloseTo(Math.PI, 9)
    expect(wishAngleOf(0, 1)).toBeCloseTo(-Math.PI / 2, 9) // D is to the right, the yaw turns to the left
    expect(wishAngleOf(0, -1)).toBeCloseTo(Math.PI / 2, 9)
    expect(wishAngleOf(-1, 1)).toBeCloseTo(-135 * DEG, 9)
    // a view looking east (yaw -90) wishing back faces west: the heading is the view's plus the angle, the same direction as the view reversed
    expect(wrapAngle(headingOf(-Math.PI / 2, Math.PI) - Math.PI / 2)).toBeCloseTo(0, 9)
  })

  it('decides to turn only running, far from the front, with no opponent in the guard range', () => {
    const back = Math.PI
    expect(turnsBody(back, true, Infinity)).toBe(true)
    expect(turnsBody(back, false, Infinity)).toBe(false) // walking: the retreat
    expect(turnsBody(back, true, 1.5)).toBe(false) // an opponent in reach: the retreat
    expect(turnsBody(back, true, 3)).toBe(true)
    expect(turnsBody(0, true, Infinity)).toBe(false)
    expect(turnsBody(90 * DEG, true, Infinity)).toBe(false) // a side alone is a strafe
    expect(turnsBody(135 * DEG, true, Infinity)).toBe(true)
    expect(turnsBody(back, false, Infinity, { ...FREE_WALK, needsRun: false })).toBe(true)
    expect(turnsBody(back, true, 1.5, { ...FREE_WALK, guardRange: 0 })).toBe(true)
  })

  it('wraps the short way across plus or minus 180', () => {
    expect(wrapAngle(190 * DEG)).toBeCloseTo(-170 * DEG, 9)
    expect(wrapAngle(-190 * DEG)).toBeCloseTo(170 * DEG, 9)
    expect(wrapAngle(7 * Math.PI)).toBeCloseTo(Math.PI, 9)
  })

  it('a damped approach arrives without overshoot and the same for any frame length', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
      const state = { velocity: 0 }
      let error = 3
      let peak = 0
      for (let t = 0; t < 2; t += dt) {
        const move = dampStep(state, error, dt, 0.15, 720 * DEG)
        expect(move).toBeGreaterThanOrEqual(0)
        error -= move
        peak = Math.max(peak, move / dt)
        expect(error).toBeGreaterThanOrEqual(-1e-12)
      }
      expect(error).toBeLessThan(1e-3)
      expect(peak).toBeLessThanOrEqual(720 * DEG + 1e-9)
    }
  })

  const run = (walk: ReturnType<typeof createFreeWalk>, frames: number, input: { forward: number; right: number; running: boolean; viewYaw?: number; nearest?: number }): number[] => {
    const yaws: number[] = []
    for (let i = 0; i < frames; i++) {
      const out = walk.step({ dt: FRAME, viewYaw: input.viewYaw ?? 0, forward: input.forward, right: input.right, running: input.running, nearest: input.nearest ?? Infinity, active: true })
      yaws.push(out.bodyYaw ?? input.viewYaw ?? 0)
    }
    return yaws
  }

  it('running back turns the body to face the camera in about a third of a second, without a jump, the short way', () => {
    const walk = createFreeWalk()
    const yaws = run(walk, 60, { forward: -1, right: 0, running: true })
    const target = Math.PI
    const reached = yaws.findIndex((yaw) => Math.abs(wrapAngle(target - yaw)) < 3 * DEG)
    expect(reached).toBeGreaterThan(8)
    expect(reached * FRAME).toBeLessThan(0.4)
    const steps = yaws.map((yaw, i) => Math.abs(yaw - (i === 0 ? 0 : yaws[i - 1]!)))
    expect(Math.max(...steps)).toBeLessThan(15 * DEG) // never a snap
    expect(walk.state.free).toBe(true)
    expect(walk.state.latched).toBe(true)
  })

  it('takes the short way across 180: a view at +170 wishing back and to the left turns 135, not 225', () => {
    const walk = createFreeWalk()
    const yaws = run(walk, 40, { forward: -1, right: -1, running: true, viewYaw: 170 * DEG })
    expect(Math.max(...yaws) - Math.min(...yaws)).toBeLessThanOrEqual(135 * DEG + 1e-6)
    expect(wrapAngle(yaws[39]! - (170 + 135) * DEG)).toBeCloseTo(0, 1)
  })

  it('walking back near an opponent keeps the retreat: the body follows the view', () => {
    const walk = createFreeWalk()
    run(walk, 30, { forward: -1, right: 0, running: false, nearest: 1.2 })
    expect(walk.state.bodyYaw).toBeNull()
    expect(walk.state.free).toBe(false)
    run(walk, 30, { forward: -1, right: 0, running: true, nearest: 1.2 })
    expect(walk.state.latched).toBe(false)
  })

  it('holds its facing when the keys are let go, then follows the view back once the view is turned away or brought behind', () => {
    const walk = createFreeWalk()
    run(walk, 40, { forward: -1, right: 0, running: true })
    run(walk, 60, { forward: 0, right: 0, running: false })
    expect(walk.state.latched).toBe(true)
    expect(walk.state.bodyYaw!).toBeCloseTo(Math.PI, 2)
    // the view brought behind the body (a recentring): the body is the view's again
    run(walk, 30, { forward: 0, right: 0, running: false, viewYaw: Math.PI })
    expect(walk.state.latched).toBe(false)
    expect(walk.state.bodyYaw).toBeNull()
    // the view turned by hand far from the facing: the body eases back to it
    const other = createFreeWalk()
    run(other, 40, { forward: -1, right: 0, running: true })
    const yaws = run(other, 60, { forward: 0, right: 0, running: false, viewYaw: 90 * DEG })
    expect(other.state.latched).toBe(false)
    expect(Math.max(...yaws.map((yaw, i) => Math.abs(yaw - (i === 0 ? Math.PI : yaws[i - 1]!))))).toBeLessThan(15 * DEG)
  })

  it('holds the facing something else turned it to (up from the floor facing away), and gives it back to the view with no jump', () => {
    const walk = createFreeWalk()
    run(walk, 5, { forward: 0, right: 0, running: false })
    walk.turned(0, 150 * DEG)
    run(walk, 30, { forward: 0, right: 0, running: false })
    expect(walk.state.bodyYaw!).toBeCloseTo(150 * DEG, 6)
    // a step forward takes the body back to the view, turning
    const yaws = run(walk, 60, { forward: 1, right: 0, running: false })
    expect(Math.max(...yaws.map((yaw, i) => Math.abs(yaw - (i === 0 ? 150 * DEG : yaws[i - 1]!))))).toBeLessThan(15 * DEG)
    expect(walk.state.bodyYaw).toBeNull()
  })

  it('turns from where the view is when the body followed it: moved while the body was down (not stepped), it does not turn from the old view', () => {
    const walk = createFreeWalk()
    run(walk, 5, { forward: 0, right: 0, running: false })
    // the body is down: not stepped, the mouse turns the view 90 degrees and the body follows it
    walk.turned(90 * DEG, 180 * DEG)
    expect(walk.state.bodyYaw!).toBeCloseTo(-90 * DEG, 6)
    run(walk, 30, { forward: 0, right: 0, running: false, viewYaw: 90 * DEG })
    expect(walk.state.bodyYaw!).toBeCloseTo(-90 * DEG, 6)
  })

  it('turns from the view when it never stepped in the third person (fell in the first, seen from outside before getting up)', () => {
    const walk = createFreeWalk()
    walk.turned(30 * DEG, 180 * DEG)
    expect(walk.state.bodyYaw!).toBeCloseTo(-150 * DEG, 6)
  })

  it('lets go outside the third person', () => {
    const walk = createFreeWalk()
    run(walk, 40, { forward: -1, right: 0, running: true })
    const out = walk.step({ dt: FRAME, viewYaw: 0, forward: -1, right: 0, running: true, nearest: Infinity, active: false })
    expect(out.bodyYaw).toBeNull()
  })

  it('recentres the view behind the body with no frame jumping more than the limit, the short way across 180', () => {
    for (const [from, to] of [
      [0, Math.PI],
      [170 * DEG, -170 * DEG],
      [-170 * DEG, 170 * DEG],
      [3 * Math.PI, 0.2],
      [0.5, 0.5 - 2 * Math.PI],
    ] as const) {
      const recenter = createRecenter()
      const view = { yaw: from, pitch: 0.3 }
      recenter.start(view, to)
      const frames: number[] = []
      let travelled = 0
      for (let i = 0; i < 120 && recenter.active; i++) {
        const turn = recenter.step(view, FRAME)
        if (!turn) break
        view.yaw += turn.yaw
        view.pitch += turn.pitch
        frames.push(Math.abs(turn.yaw))
        travelled += Math.abs(turn.yaw)
      }
      expect(recenter.active).toBe(false)
      expect(Math.max(...frames)).toBeLessThan(15 * DEG)
      expect(frames.length * FRAME).toBeLessThan(0.7)
      expect(frames.length * FRAME).toBeGreaterThan(0.2)
      expect(Math.abs(wrapAngle(view.yaw - to))).toBeLessThan(0.5 * DEG)
      expect(view.pitch).toBeCloseTo(FREE_WALK.recenterPitch * DEG, 1)
      // the short way: the distance covered is the wrapped difference
      expect(travelled).toBeLessThanOrEqual(Math.abs(wrapAngle(to - from)) + 0.5 * DEG)
    }
  })

  it('a hand on the mouse ends the recentring', () => {
    const recenter = createRecenter()
    const view = { yaw: 0, pitch: 0 }
    recenter.start(view, Math.PI)
    const turn = recenter.step(view, FRAME)!
    view.yaw += turn.yaw
    view.pitch += turn.pitch
    expect(recenter.step(view, FRAME)).not.toBeNull()
    view.yaw += 2 * DEG // the mouse
    expect(recenter.step(view, FRAME)).toBeNull()
    expect(recenter.active).toBe(false)
  })

  const turned = (): ReturnType<typeof createFreeWalk> => {
    const walk = createFreeWalk()
    run(walk, 40, { forward: -1, right: 0, running: true })
    expect(walk.state.latched).toBe(true)
    return walk
  }

  it('lets the turn go when an opponent comes into the guard range, or a fight begins', () => {
    const near = turned()
    run(near, 5, { forward: -1, right: 0, running: true, nearest: 1.5 })
    expect(near.state.latched).toBe(false)
    const fight = turned()
    for (let i = 0; i < 5; i++) fight.step({ dt: FRAME, viewYaw: 0, forward: 0, right: 0, running: false, nearest: Infinity, fighting: true, active: true })
    expect(fight.state.latched).toBe(false)
    // and a fight begun does not latch a new turn
    const fresh = createFreeWalk()
    for (let i = 0; i < 5; i++) fresh.step({ dt: FRAME, viewYaw: 0, forward: -1, right: 0, running: true, nearest: Infinity, fighting: true, active: true })
    expect(fresh.state.latched).toBe(false)
  })

  it('a fresh press that does not ask for the turn lets go of the one held: S without Shift is the retreat again', () => {
    const walk = turned()
    run(walk, 10, { forward: 0, right: 0, running: false })
    expect(walk.state.latched).toBe(true)
    run(walk, 5, { forward: -1, right: 0, running: false })
    expect(walk.state.latched).toBe(false)
    // Shift let go while S is still held keeps the turn
    const held = turned()
    run(held, 30, { forward: -1, right: 0, running: false })
    expect(held.state.latched).toBe(true)
  })

  it('a recentring (holding) keeps the turn while the view moves far from where it was', () => {
    const walk = turned()
    run(walk, 5, { forward: 0, right: 0, running: false })
    for (let i = 0; i < 10; i++) walk.step({ dt: FRAME, viewYaw: (i + 1) * 10 * DEG, forward: 0, right: 0, running: false, nearest: Infinity, active: true, holding: true })
    expect(walk.state.latched).toBe(true)
  })

  it('a damped approach takes either sign and a velocity against it, and a stalled frame does not leap', () => {
    const state = { velocity: 5 }
    let error = -1
    for (let i = 0; i < 300; i++) {
      const move = dampStep(state, error, FRAME, 0.1, 720 * DEG)
      expect(move).toBeLessThanOrEqual(1e-12)
      error -= move
      expect(error).toBeLessThanOrEqual(1e-9)
    }
    expect(Math.abs(error)).toBeLessThan(1e-3)
    for (const dt of [0.25, 0.5, 2]) {
      const long = { velocity: 0 }
      expect(Math.abs(dampStep(long, Math.PI, dt, 0.1, 720 * DEG))).toBeLessThanOrEqual(720 * DEG * 0.1 + 1e-9)
    }
  })

  it('recentres through long frames without a leap or an overshoot', () => {
    for (const dt of [0.25, 0.5]) {
      const recenter = createRecenter()
      const view = { yaw: 0, pitch: 0 }
      recenter.start(view, Math.PI)
      let steps = 0
      for (; steps < 200 && recenter.active; steps++) {
        const turn = recenter.step(view, dt)
        if (!turn) break
        expect(Math.abs(turn.yaw)).toBeLessThanOrEqual(720 * DEG * 0.1 + 1e-9)
        view.yaw += turn.yaw
        view.pitch += turn.pitch
        expect(view.yaw).toBeLessThanOrEqual(Math.PI + 1e-9)
      }
      expect(recenter.active).toBe(false)
      expect(Math.abs(wrapAngle(view.yaw - Math.PI))).toBeLessThan(1 * DEG)
    }
  })
})
