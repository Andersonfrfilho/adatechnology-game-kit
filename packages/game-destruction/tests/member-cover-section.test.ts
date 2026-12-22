import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent } from '../src'

/** A 7.62x51 ball round as the arsenal has it (9.7 g at 850 m/s, 120 mm into structural concrete). */
const RIFLE = { energy: 0.5 * 0.0097 * 850 * 850, caliber: 7.8, penetration: { concrete: 120 } }
/**
 * What a round that stays in a member takes out of it: the crater of its face (`MEMBER_CRATER_CALIBRES` calibres across, `ROUND_CRATER_CALIBRES` deep) and the tunnel
 * of its calibre on to as deep as it goes in. What the band loses to each round that only craters.
 */
const CRATER_DEPTH = (2 * RIFLE.caliber) / 1000
const CRATER = (Math.PI / 3) * ((3.4 * RIFLE.caliber) / 1000) ** 2 * CRATER_DEPTH + Math.PI * (RIFLE.caliber / 2000) ** 2 * (RIFLE.penetration.concrete / 1000 - CRATER_DEPTH)
/** Shares of a band of 10 cm (`MEMBER_BAND`) a member is cut at (`MEMBER_CUT_LOSS`). */
const BAND = 0.1
const CUT = 0.9

/** A reinforced concrete column of `side` cast in blocks one bay of its cage across and as deep (as the poles and pillars of the kit are), on a footing set in the ground. */
const column = (side: number, length = 1): DestructibleSpec => {
  const cast = { reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 }, units: { size: [0.1, 0.1, 0.1] as [number, number, number], bond: 'stack' as const, mortar: 'concrete' }, structure: { role: 'column' as const } }
  return {
    name: 'column',
    fixed: true,
    parts: [
      { id: 'foot', material: 'concrete', shape: { kind: 'box', size: [side + 0.1, 0.3, side + 0.1] }, position: [0, 0.15, 0], mass: 80, anchored: true },
      { id: 'shaft', material: 'concrete', shape: { kind: 'box', size: [side, length, side] }, position: [0, 0.3 + length / 2, 0], mass: 2400 * side * side * length, ...cast },
      { id: 'top', material: 'concrete', shape: { kind: 'box', size: [side, 2, side] }, position: [0, 1.3 + length, 0], mass: 4800 * side * side, ...cast },
    ],
    joints: [
      { a: 'foot', b: 'shaft', kind: 'rebar' },
      { a: 'shaft', b: 'top', kind: 'rebar' },
    ],
  }
}

/** Rounds fired at one band of the shaft (its middle, 0.85 m up), across its face, until it is cut: the ones that hit. */
const roundsToCut = (side: number, length: number): { rounds: number; chips: number } => {
  const world = createDestruction({ seed: 5 })
  world.add(column(side, length), { id: 'c' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const across = side / 2 - 0.03
  let rounds = 0
  for (; rounds < 1000 && !events.some((e) => e.type === 'collapse'); rounds++) {
    // a shooter walks the rounds across the face at one height, from edge to edge and back
    const x = -across + ((2 * across * ((rounds * 7) % 11)) / 10)
    world.shoot([x, 0.85, 6], [0, 0, -1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
    for (let t = 0; t < 0.05; t += 1 / 60) world.update(1 / 60)
  }
  return { rounds, chips: events.filter((e) => e.type === 'chip' && e.part === 'shaft').length }
}

describe('a block of cover a round breaks off a member takes its concrete out of the section', () => {
  // a shaft 1 m long has its blocks on its bands; one 0.985 m long has bands of 9.85 cm under blocks of 10 cm, each block across two of them
  it.each([
    [0.2, 1],
    [0.26, 1],
    [0.3, 1],
    [0.26, 0.985],
    [0.3, 0.985],
  ])('a %s m column (shaft %s m) is cut by fewer rounds than its band takes in craters alone, and by no fewer than with the cover of its face gone', (side, length) => {
    const { rounds, chips } = roundsToCut(side, length)
    const band = side * side * (length / Math.round(length / BAND))
    // the craters alone, with nothing of the blocks that broke off counted, needed this many rounds: the cover that came off is concrete gone from the band too
    expect(chips).toBeGreaterThan(0)
    expect(rounds).toBeLessThan((CUT * band) / CRATER)
    // and it is never faster than all the cover round the section out at once (3 cm outside the stirrups, `REBAR_COVER`, on the four faces: the corner blocks
    // carry it on two) and the rest taken a crater at a time: the core inside the cage does not spall, it goes with the band
    const cover = 4 * side * 0.03 * (band / (side * side))
    expect(rounds).toBeGreaterThanOrEqual(Math.floor((CUT * band - cover) / CRATER))
  })
})
