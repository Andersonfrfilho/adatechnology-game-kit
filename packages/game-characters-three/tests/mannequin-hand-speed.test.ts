import { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it } from 'vitest'

import { openCloseFight } from './support/close-fight'

/**
 * No hand leaps in a fight (review of the punches, 2026-12-22: 20 to 35 cm in a frame from too near): as drawn, a fist goes no faster than a blow does, at 60 and at 30 frames a second, whatever moved it.
 */
const BLOWS = ['jab', 'punch_right', 'hook', 'uppercut'] as const
const HEIGHTS = { elder_m: 1.55, tall_m: 1.6, average_f: 1.45 } as const
type Id = keyof typeof HEIGHTS
const IDS = Object.keys(HEIGHTS) as Id[]
/** Out of everybody's reach: the blow is its clip alone. */
const FAR = 2.6

/**
 * The fastest a hand may go as drawn (m/s): the fastest fist of the clips alone, with nobody in reach (the first test measures it: the cross, 7.6 m/s), so a hand that something moves is never
 * faster than a blow. A hair more for the rounding.
 */
const CEILING = pure.CLOSE_STRIKE_DEFAULTS.handSpeed + 1e-6
/** The seconds a blow takes to come in from the pose before it (`FIGHT_BLEND_CHAIN`): from there on the body plays the blow's clip alone. */
const BLENDED = 0.15

type Bench = Awaited<ReturnType<typeof openCloseFight>>
let bench: Bench
beforeAll(async () => {
  bench = await openCloseFight(true)
  bench.room.setCameraMode('third')
}, 300_000)

const ready = (id: Id, at: number): void => {
  const { play, frames, standAt } = bench
  play.fightVitals(id)?.reset()
  play.fightVitals('player')?.reset()
  for (let k = 0; k < 5; k++) {
    standAt(id, at, HEIGHTS[id], 0)
    frames(10)
  }
}
/** Throws `chain` (each blow at the contact of the one before, `aims` where each looks) and answers how fast the hands went and how deep the arms were. */
const thrown = (id: Id, at: number, chain: readonly string[], fps: number, aims?: readonly number[]) => {
  const { play, frames, standAt, deepest, handSpeed } = bench
  ready(id, at)
  const speed = handSpeed()
  speed(1)
  let [fastest, ever, contact, over, next] = [0, 0, 0, 0, 0]
  const press = (): void => {
    if (aims) standAt(id, at, aims[next]!, 0)
    play.act(chain[next++]!)
  }
  const { contacts } = play.fight
  press()
  for (let k = 0; k < 1.85 * fps; k++) {
    const seen = play.fight.contacts
    play.fightVitals(id)?.reset()
    play.fightVitals('player')?.reset()
    frames(1, 1 / fps)
    const v = speed(1 / fps)
    fastest = Math.max(fastest, v)
    const depth = at < FAR ? deepest(id) : 0
    ever = Math.max(ever, depth)
    if (depth > 0.01) over++
    if (play.fight.contacts > seen) {
      contact = Math.max(contact, depth)
      if (next < chain.length) press()
    }
  }
  expect(play.fight.contacts - contacts).toBe(chain.length)
  const row = `${id} ${at} m ${fps} fps ${chain.join('+')}${aims ? ` at ${aims.join()}` : ''}: ${fastest.toFixed(1)} m/s (${((fastest / fps) * 100).toFixed(1)} cm a frame), depth ${(ever * 100).toFixed(1)} cm, at the contact ${(contact * 100).toFixed(1)} cm, over 1 cm for ${over} frames`
  return { fastest, row }
}
const CHAINS = [...BLOWS.map((blow) => [blow]), BLOWS]

describe('no hand leaps in a fight', () => {
  it('the ceiling is the fastest fist of the clips alone', () => {
    const { play, frames, handSpeed, avatar } = bench
    let fastest = 0
    for (const strike of BLOWS) {
      ready('elder_m', FAR)
      const speed = handSpeed()
      play.act(strike)
      for (let k = 0; k < 60; k++) {
        frames(1)
        const now = speed(1 / 60)
        if (avatar().fight.state === 'strike' && avatar().fight.timeline!.time > BLENDED) fastest = Math.max(fastest, now)
      }
    }
    console.log(`the fastest fist of the clips: ${fastest.toFixed(2)} m/s`)
    expect(fastest).toBeLessThan(CEILING)
    expect(fastest).toBeGreaterThan(0.9 * CEILING)
  }, 120_000)

  it.each(IDS)('from too near, in front of %s', (id) => {
    const rows: string[] = []
    let fastest = 0
    expect(bench.play.cast(id, 'untrained')).toBe(true)
    for (const at of [0.5, 0.7]) for (const fps of [60, 30]) for (const chain of CHAINS) {
      const near = thrown(id, at, chain, fps)
      fastest = Math.max(fastest, near.fastest)
      rows.push(near.row)
    }
    console.log(rows.join('\n'))
    expect(fastest).toBeLessThanOrEqual(CEILING)
  }, 300_000)
})
