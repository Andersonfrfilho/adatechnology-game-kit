import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { createFistStoop } from '../src/avatar/mannequin-stoop'

/** The turn of a body that walks round who it strikes (`FistStoop.follow`): little by little, at one speed whatever the frames, and back once the blow landed. */
const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ sex: 'male', stature: 1.75, age: 30, build: 1 }))
const DEG = Math.PI / 180
const CONTACT = 0.5
/** The most the walk may turn the body, degrees a second, and how far across its chest the arm gets by itself, degrees. */
const MOST = 180
const REACHED = 20

type Walk = { readonly fps: number; readonly bearingAt: (t: number) => number; readonly hand?: 'L' | 'R'; readonly walks?: boolean }
/** The turn at every frame of a punch at a target `bearingAt` degrees to the left of where the room has the body, from its press to well after its contact. */
const turnsOf = ({ fps, bearingAt, hand = 'R', walks = true }: Walk) => {
  const stoop = createFistStoop(skeleton)
  const at = bearingAt(0) * DEG
  stoop.face([Math.sin(at), 1.5, Math.cos(at)], CONTACT, 0)
  const turns = [0]
  let landed = 0
  for (let frame = 1; frame <= 2 * fps; frame++) {
    const t = frame / fps
    if (walks && t <= CONTACT + 1e-9) stoop.follow(bearingAt(t) * DEG, hand)
    turns.push(stoop.turn(1 / fps, 0) / DEG)
    if (t <= CONTACT + 1e-9) landed = turns.at(-1)!
  }
  return { turns, landed, fastest: Math.max(...turns.slice(1).map((turn, k) => Math.abs(turn - turns[k]!) * fps)) }
}

describe('the turn of a body walking round who it strikes', () => {
  // past 25 degrees this long before the contact, at the speed of somebody passed at half a metre
  const crossing = (before: number) => (t: number): number => 25 + 65 * (t - (CONTACT - before))

  it.each([0.1, 0.05, 0.02].flatMap((before) => [30, 60, 120].map((fps) => [before, fps] as const)))('a target past 25 degrees %f s before the contact, at %i fps: no leap, and within the arm as it lands', (before, fps) => {
    const { landed, turns, fastest } = turnsOf({ fps, bearingAt: crossing(before) })
    expect(fastest).toBeLessThanOrEqual(MOST + 1e-6)
    expect(crossing(before)(CONTACT) - landed).toBeCloseTo(REACHED, 1)
    expect(turns.at(-1)).toBeCloseTo(0, 6)
  })

  it('turns as far whatever the frames', () => {
    const [slow, , fast] = [30, 60, 120].map((fps) => turnsOf({ fps, bearingAt: crossing(0.1) }).landed)
    expect(Math.abs(slow! - fast!)).toBeLessThan(0.1)
  })

  it('a target put aside at once is gone after at the same speed', () => {
    for (const fps of [30, 60, 120]) expect(turnsOf({ fps, bearingAt: (t) => (t < 0.4 ? 0 : 60) }).fastest).toBeLessThanOrEqual(MOST + 1e-6)
  })

  it('one that begins 30 degrees aside is turned to as before, and followed from there', () => {
    const bearingAt = (t: number): number => 30 + 65 * t
    const { landed } = turnsOf({ fps: 60, bearingAt })
    const still = turnsOf({ fps: 60, bearingAt, walks: false })
    expect(still.landed).toBeCloseTo(30, 6)
    expect(bearingAt(CONTACT) - landed).toBeCloseTo(REACHED, 1)
  })

  it('on the side of the arm there is nothing to turn for until it is far there', () => {
    expect(Math.max(...turnsOf({ fps: 60, bearingAt: (t) => 80 * t, hand: 'L' }).turns.map(Math.abs))).toBe(0)
    expect(turnsOf({ fps: 60, bearingAt: (t) => 120 * t, hand: 'L' }).landed).toBeCloseTo(15, 1)
  })
})
