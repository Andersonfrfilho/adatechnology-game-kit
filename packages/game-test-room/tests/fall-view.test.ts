import { describe, expect, it } from 'vitest'

import { createFallView, FALL_PITCH_DOWN_MAX, FALL_PITCH_UP_HEADLESS, FALL_PITCH_UP_MAX } from '../src/fall-view'

const DEG = Math.PI / 180
const FRAME = 1 / 60
/** The knock's own ramp: down in a quarter of a second, eased (`player.ts`). */
const fallenAt = (t: number): number => {
  const lying = Math.min(1, t / 0.25)
  return lying * lying * (3 - 2 * lying)
}

describe('the first-person view of a fall', () => {
  const run = (head: (t: number) => number | null, faceDown = false) => {
    const view = createFallView()
    let turn = 0
    let highest = -Infinity
    let before = { pitch: 0, roll: 0 }
    for (let i = 1; i <= 120; i++) {
      const t = i * FRAME
      view.step(FRAME, { look: 0, fallen: fallenAt(t), head: head(t), faceDown, rollSide: 1 })
      turn = Math.max(turn, Math.hypot(view.pitch - before.pitch, view.roll - before.roll))
      highest = Math.max(highest, view.pitch)
      before = { pitch: view.pitch, roll: view.roll }
    }
    return { turn: turn / DEG, highest: highest / DEG, end: view.pitch / DEG, view }
  }

  // `FALL_TURN_RATE` in pitch and in roll at once: 1.67° each in a frame, 2.36° together
  it('never snaps: under 2.5 degrees a frame, the head turning at once', () => {
    for (const faceDown of [false, true]) expect(run(() => null, faceDown).turn).toBeLessThan(2.5)
    expect(run(() => 90 * DEG).turn).toBeLessThan(2.5)
  })

  it('never turns up past the limit, even lying on the back looking at the sky', () => {
    const { highest, end } = run(() => 90 * DEG)
    expect(highest).toBeLessThanOrEqual(FALL_PITCH_UP_MAX / DEG + 1e-6)
    expect(end).toBeGreaterThan(20)
    // the horizon stays on the screen: the turn up is under half the height of a 60° lens
    expect(highest).toBeLessThan(30)
  })

  it('keeps the old 60 degrees up for a body that does not say where its head faces: its trunk, not hidden, stays out of the view', () => {
    const { end } = run(() => null)
    expect(end).toBeGreaterThan(55)
    expect(end).toBeLessThanOrEqual(FALL_PITCH_UP_HEADLESS / DEG + 1e-6)
  })

  it('goes further down than up: a face to the floor sees the floor', () => {
    const { end } = run(() => -90 * DEG)
    expect(end).toBeLessThan(-55)
    expect(end).toBeGreaterThanOrEqual(-FALL_PITCH_DOWN_MAX / DEG - 1e-6)
  })

  it('stays off the sky while the head does not face up', () => {
    expect(run(() => 0).highest).toBeLessThan(1)
    expect(run((t) => (t < 0.8 ? 0 : 60 * DEG)).view.pitch).toBeGreaterThan(0)
  })

  it('comes back to the look once up, without a snap', () => {
    const { view } = run(() => null)
    let turn = 0
    let before = view.pitch
    for (let i = 0; i < 120; i++) {
      view.step(FRAME, { look: 0, fallen: 0, head: null, faceDown: false, rollSide: 1 })
      turn = Math.max(turn, Math.abs(view.pitch - before))
      before = view.pitch
    }
    expect(view.pitch).toBe(0)
    expect(turn / DEG).toBeLessThan(2.5)
  })
})
