import { describe, expect, it } from 'vitest'
import { createDrivingHands, DRIVING_HANDS_DEFAULTS } from '../src'

const STEP = 1 / 60
/** A fast turn of the wheel by hand, radians a second (a turn and a half in about a second and a half). */
const TURN_RATE = 6

describe("a driver's hands", () => {
  it('hold the rim at rest and go round with a small turn of the wheel', () => {
    const hands = createDrivingHands()
    let wheel = 0
    for (let t = 0; t < 0.2; t += STEP) hands.update(STEP, (wheel += 3 * STEP))
    expect(hands.left.hold).toBe(1)
    expect(hands.right.hold).toBe(1)
    expect(hands.left.at).toBeCloseTo(wheel, 5)
    expect(hands.right.at).toBeCloseTo(wheel, 5)
  })

  it('through a turn and a half lock to lock no hand goes past its reach, and the wheel is never let go of by both', () => {
    const hands = createDrivingHands()
    let wheel = 0
    let regrips = 0
    let wasHolding = true
    for (const way of [1, -1, 1]) {
      for (let t = 0; t < 1.6; t += STEP) {
        hands.update(STEP, (wheel += way * TURN_RATE * STEP))
        for (const hand of [hands.left, hands.right]) expect(Math.abs(hand.at)).toBeLessThanOrEqual(DRIVING_HANDS_DEFAULTS.reachLimit + TURN_RATE * STEP)
        expect(Math.max(hands.left.hold, hands.right.hold)).toBe(1)
        const holding = hands.left.hold === 1
        if (wasHolding && !holding) regrips++
        wasHolding = holding
      }
    }
    // each turn of 9.6 rad takes the hand off to hold again several times
    expect(regrips).toBeGreaterThanOrEqual(6)
  })

  it('turning left the left hand, going down the rim, lets go first and takes the rim again ahead of its place; the wheel held still, it goes back to its place', () => {
    const hands = createDrivingHands()
    const r = DRIVING_HANDS_DEFAULTS
    let wheel = 0
    while (hands.left.hold === 1) hands.update(STEP, (wheel += TURN_RATE * STEP))
    const off = hands.left.at
    expect(off).toBeGreaterThan(r.firstAt)
    expect(off).toBeLessThan(r.regripAt)
    expect(hands.right.hold).toBe(1)
    for (let t = 0; t < r.regripSeconds; t += STEP) hands.update(STEP, (wheel += TURN_RATE * STEP))
    expect(hands.left.hold).toBe(1)
    expect(hands.left.at).toBeLessThan(0)
    for (let t = 0; t < r.regripSeconds * 4; t += STEP) hands.update(STEP, wheel)
    expect(hands.left.hold).toBe(1)
    expect(hands.right.hold).toBe(1)
    expect(hands.left.at).toBe(0)
    expect(hands.right.at).toBe(0)
  })

  it('to change gear the hand on the lever side leaves the rim, takes the knob, moves the lever and comes back; the other hand keeps the wheel', () => {
    const hands = createDrivingHands()
    const r = DRIVING_HANDS_DEFAULTS
    expect(hands.leverThrow).toBe(1)
    hands.shift('right')
    let onKnob = 0
    let throwAtGrip = -1
    let leftHeld = true
    for (let t = 0; t < r.leverReachSeconds * 2 + r.leverHoldSeconds + 2 * STEP; t += STEP) {
      hands.update(STEP, 0)
      leftHeld &&= hands.left.hold === 1 && hands.left.toLever === 0
      if (hands.right.toLever > 0.999) {
        if (throwAtGrip < 0) throwAtGrip = hands.leverThrow
        onKnob += STEP
      }
    }
    // the lever does not move before the hand is on the knob, and has moved before the hand leaves it
    expect(throwAtGrip).toBeLessThan(0.05)
    expect(onKnob).toBeGreaterThan(r.leverHoldSeconds * 0.8)
    expect(leftHeld).toBe(true)
    expect(hands.right.toLever).toBe(0)
    expect(hands.right.hold).toBe(1)
    expect(hands.leverThrow).toBe(1)
  })

  it('while one hand is on the lever the other does not let go of the rim before its reach ends', () => {
    const hands = createDrivingHands()
    hands.shift('right')
    let wheel = 0
    let let_go_at = 0
    for (let t = 0; t < 0.36; t += STEP) {
      hands.update(STEP, (wheel += TURN_RATE * STEP))
      if (!let_go_at && hands.left.hold < 1) let_go_at = Math.abs(wheel)
    }
    expect(let_go_at === 0 || let_go_at > DRIVING_HANDS_DEFAULTS.regripAt).toBe(true)
  })
  it('to work a control a hand leaves the rim, gets to it, works it there and comes back; the other hand keeps the wheel', () => {
    const hands = createDrivingHands()
    hands.reset(0)
    expect(hands.work('left', 'lights')).toBe(true)
    expect(hands.left.control).toBe('lights')
    let acted: string | null = null
    let actedAt = -1
    let reachedAtAct = 0
    let peak = 0
    for (let frame = 0; frame < 60; frame++) {
      const got = hands.update(1 / 60, 0)
      if (got) {
        expect(acted, 'worked once').toBeNull()
        acted = got
        actedAt = frame
        reachedAtAct = hands.left.toControl
      }
      peak = Math.max(peak, hands.left.toControl)
      expect(hands.right.hold).toBe(1)
      expect(hands.left.hold).toBeCloseTo(1 - hands.left.toControl, 6)
    }
    // the control is worked when the hand is on it, not when the key went down
    expect(acted).toBe('lights')
    expect(actedAt).toBeGreaterThan(5)
    expect(reachedAtAct).toBeGreaterThan(0.99)
    expect(peak).toBeGreaterThan(0.99)
    expect(hands.left.toControl).toBe(0)
    expect(hands.left.control).toBeNull()
    expect(hands.left.hold).toBe(1)
  })

  it('one hand always keeps the wheel: a second switch waits for the first hand to be back, a held control is refused meanwhile', () => {
    const hands = createDrivingHands()
    hands.reset(0)
    const acted: string[] = []
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        const done = hands.update(1 / 60, 0)
        if (done) acted.push(done)
        // never both hands off the rim
        expect(Math.max(hands.left.hold, hands.right.hold)).toBe(1)
      }
    }
    expect(hands.work('left', 'wipers')).toBe(true)
    run(1 / 60)
    // the radio waits its turn; the horn (held) does not queue
    expect(hands.work('right', 'radio')).toBe(true)
    expect(hands.work('left', 'horn', () => true)).toBe(false)
    expect(hands.right.toControl).toBe(0)
    run(1.5)
    expect(acted).toEqual(['wipers', 'radio'])
    expect(hands.left.hold).toBe(1)
    expect(hands.right.hold).toBe(1)
    // during a gear change a switch waits too, and is thrown once the lever hand is back
    hands.shift('right')
    run(1 / 60)
    expect(hands.work('left', 'lights')).toBe(true)
    expect(hands.left.toControl).toBe(0)
    run(1.5)
    expect(acted).toEqual(['wipers', 'radio', 'lights'])
    // a gear change asked for while a hand works a control waits: the hand on the lever's side is not taken off too
    expect(hands.work('left', 'lights')).toBe(true)
    hands.shift('right')
    run(1 / 60)
    expect(hands.right.toLever).toBe(0)
  })

  it('a stalk clicked three times: the hand stays on it for the three clicks and comes back once', () => {
    const hands = createDrivingHands()
    const r = DRIVING_HANDS_DEFAULTS
    hands.reset(0)
    for (let i = 0; i < 3; i++) expect(hands.work('left', 'lights', undefined, 'stalk')).toBe(true)
    const acted: number[] = []
    let returns = 0
    let wasOn = false
    for (let t = 0; t < 2; t += 1 / 240) {
      if (hands.update(1 / 240, 0)) acted.push(t)
      const on = hands.left.toControl > 0.999
      if (wasOn && !on) returns++
      wasOn = on
    }
    expect(acted).toHaveLength(3)
    expect(returns).toBe(1)
    // a click every hold time, not a trip to the rim and back between them
    expect(acted[2]! - acted[0]!).toBeLessThan(2 * r.controlHoldSeconds + 0.05)
    // more than a driver keys ahead is refused
    for (let i = 0; i < 5; i++) hands.work('left', 'lights', undefined, 'stalk')
    expect(hands.work('left', 'lights', undefined, 'stalk')).toBe(false)
  })
})
