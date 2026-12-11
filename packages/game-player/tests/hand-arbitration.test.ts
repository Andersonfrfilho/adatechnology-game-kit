import type { HandPose, HandTargets } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { arbitrateHands } from '../src'
import type { HandSources } from '../src'

type Hand = 'R' | 'L'
/** A pose that names its source by its x, so the test reads which source a hand follows. */
const TAGS = ['rails', 'gesture', 'offHand', 'door', 'twist', 'usePiece', 'bare', 'carry', 'tool'] as const
type Tag = (typeof TAGS)[number]
const poseOf = (tag: Tag): HandPose => ({ position: [TAGS.indexOf(tag) + 1, 0, 0], quaternion: [0, 0, 0, 1] })
const on = (tag: Tag, hand: Hand = 'R'): HandTargets => ({ [hand]: poseOf(tag) })
const tagOf = (targets: HandTargets | null, hand: Hand = 'R'): Tag | 'none' => {
  const x = targets?.[hand]?.position[0]
  return x === undefined ? 'none' : (TAGS[x - 1] ?? 'none')
}
const layer = (tag: Tag, hand: Hand) => (base: HandTargets | null): HandTargets => ({ ...(base ?? {}), ...on(tag, hand) })

/** Nothing wants the hands. */
const EMPTY: HandSources = {
  pushing: false,
  rails: () => null,
  door: null,
  use: null,
  piece: false,
  offPiece: false,
  carry: () => null,
  twist: null,
  tool: () => null,
  offHand: (base) => base,
  gesture: (base) => base,
}

/** The sources over what the hands hold, strongest first. */
const TOP = ['push', 'rails', 'gesture', 'offHand', 'door', 'held'] as const
const withTop = (level: (typeof TOP)[number], sources: HandSources, hand: Hand = 'R'): HandSources => {
  switch (level) {
    case 'push': return { ...sources, pushing: true }
    case 'rails': return { ...sources, rails: () => on('rails', hand) }
    case 'gesture': return { ...sources, gesture: layer('gesture', hand) }
    case 'offHand': return { ...sources, offHand: layer('offHand', hand) }
    case 'door': return { ...sources, door: on('door', hand) }
    case 'held': return { ...sources, tool: () => on('tool', hand) }
  }
}
const expectedTop = (level: (typeof TOP)[number]): Tag | 'none' => (level === 'push' ? 'none' : level === 'held' ? 'tool' : level)

/** What the hands hold with a piece in the hand, strongest first (the use is seen in the view). */
const PIECE = ['twist', 'usePiece', 'carry'] as const
const withPiece = (level: (typeof PIECE)[number], sources: HandSources): HandSources => {
  switch (level) {
    case 'twist': return { ...sources, twist: on('twist') }
    case 'usePiece': return { ...sources, use: { inView: () => true, bare: () => on('bare'), withPiece: () => on('usePiece') } }
    case 'carry': return { ...sources, carry: () => on('carry') }
  }
}
/** What the hands hold with no piece in the hand, strongest first. */
const BARE = ['bare', 'carry', 'tool'] as const
const withBare = (level: (typeof BARE)[number], sources: HandSources): HandSources => {
  switch (level) {
    case 'bare': return { ...sources, use: { inView: () => true, bare: () => on('bare'), withPiece: () => on('usePiece') } }
    case 'carry': return { ...sources, carry: () => on('carry') }
    case 'tool': return { ...sources, tool: () => on('tool') }
  }
}

const pairs = <T>(order: readonly T[]): Array<readonly [T, T]> => order.flatMap((high, i) => order.slice(i + 1).map((low) => [high, low] as const))

describe('arbitrateHands: which target each hand follows', () => {
  it('nothing wants the hands: no targets, no rails', () => {
    expect(arbitrateHands(EMPTY)).toEqual({ targets: null, rails: null })
  })

  it('the full order: push > rails > gesture > off hand > door > what the hands hold', () => {
    // all of them, then the strongest taken away one at a time: the next one takes the hand
    for (const [i, level] of TOP.entries()) {
      const sources = TOP.slice(i).reduce((s, next) => withTop(next, s), EMPTY)
      expect(tagOf(arbitrateHands(sources).targets), `with ${TOP.slice(i).join(', ')}`).toBe(expectedTop(level))
    }
  })

  for (const [high, low] of pairs(TOP)) {
    it(`${high} beats ${low}`, () => {
      expect(tagOf(arbitrateHands(withTop(high, withTop(low, EMPTY))).targets)).toBe(expectedTop(high))
      expect(tagOf(arbitrateHands(withTop(low, withTop(high, EMPTY))).targets)).toBe(expectedTop(high))
    })
  }

  for (const [high, low] of pairs(PIECE)) {
    it(`a piece in the hand: ${high} beats ${low}`, () => {
      expect(tagOf(arbitrateHands(withPiece(high, withPiece(low, { ...EMPTY, piece: true }))).targets)).toBe(high)
    })
  }

  for (const [high, low] of pairs(BARE)) {
    it(`nothing in the hand: ${high} beats ${low}`, () => {
      expect(tagOf(arbitrateHands(withBare(high, withBare(low, EMPTY))).targets)).toBe(high)
    })
  }

  it('a use not seen in the view leaves the hands to their carry; seen with a piece without a grip, they hold nothing', () => {
    const use = { inView: () => false, bare: () => on('bare'), withPiece: () => on('usePiece') }
    expect(tagOf(arbitrateHands({ ...EMPTY, piece: true, use, carry: () => on('carry') }).targets)).toBe('carry')
    expect(tagOf(arbitrateHands({ ...EMPTY, piece: true, use: { ...use, inView: () => true, withPiece: () => null }, carry: () => on('carry') }).targets)).toBe('none')
    // a piece in the off hand: the use is not a bare-handed one, so with no piece in the hand the hands keep the tool
    expect(tagOf(arbitrateHands({ ...EMPTY, offPiece: true, use: { ...use, inView: () => true }, tool: () => on('tool') }).targets)).toBe('tool')
  })

  it('the rails are answered on their own, and nothing under a push', () => {
    const rails = on('rails')
    expect(arbitrateHands({ ...EMPTY, rails: () => rails }).rails).toBe(rails)
    expect(arbitrateHands({ ...EMPTY, pushing: true, rails: () => rails })).toEqual({ targets: null, rails: null })
  })

  for (const level of ['gesture', 'offHand', 'door'] as const) {
    it(`each hand on its own: ${level} on one hand leaves the other to what it holds`, () => {
      for (const hand of ['R', 'L'] as const) {
        const other: Hand = hand === 'R' ? 'L' : 'R'
        const targets = arbitrateHands(withTop(level, { ...EMPTY, tool: () => ({ R: poseOf('tool'), L: poseOf('tool') }) }, hand)).targets
        expect(tagOf(targets, hand)).toBe(level)
        expect(tagOf(targets, other)).toBe('tool')
      }
    })
  }

  it('the two hands follow different sources at once', () => {
    const targets = arbitrateHands({ ...EMPTY, gesture: layer('gesture', 'R'), offHand: layer('offHand', 'L'), door: { R: poseOf('door'), L: poseOf('door') } }).targets
    expect(tagOf(targets, 'R')).toBe('gesture')
    expect(tagOf(targets, 'L')).toBe('offHand')
  })

  it('a piece in the hand never falls back to the tool pose', () => {
    let toolRead = false
    const targets = arbitrateHands({ ...EMPTY, piece: true, tool: () => ((toolRead = true), on('tool')) }).targets
    expect(tagOf(targets)).toBe('none')
    expect(toolRead).toBe(false)
  })

  it('reads only the use that decides: bare hands skip the view, a use out of view falls to the carry', () => {
    const read: string[] = []
    const use = {
      inView: () => (read.push('inView'), false),
      bare: () => (read.push('bare'), on('bare')),
      withPiece: () => (read.push('withPiece'), on('usePiece')),
    }
    expect(tagOf(arbitrateHands({ ...EMPTY, use }).targets)).toBe('bare')
    expect(read).toEqual(['bare'])
    read.length = 0
    const carry = () => (read.push('carry'), on('carry'))
    expect(tagOf(arbitrateHands({ ...EMPTY, use, piece: true, carry }).targets)).toBe('carry')
    expect(read).toEqual(['inView', 'carry'])
  })

  it('reads each source once, from what the hands hold up to the gesture, and the hold even under a push', () => {
    const read: string[] = []
    const sources: HandSources = {
      ...EMPTY,
      carry: () => (read.push('carry'), null),
      tool: () => (read.push('tool'), null),
      rails: () => (read.push('rails'), null),
      offHand: (base) => (read.push('offHand'), base),
      gesture: (base) => (read.push('gesture'), base),
    }
    arbitrateHands(sources)
    expect(read).toEqual(['carry', 'tool', 'rails', 'offHand', 'gesture'])
    read.length = 0
    arbitrateHands({ ...sources, pushing: true })
    expect(read).toEqual(['carry', 'tool'])
  })
})
