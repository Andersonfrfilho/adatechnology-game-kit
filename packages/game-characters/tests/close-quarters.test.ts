import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** What a fighter does with the other right against it (`skeleton/close-quarters.ts`): the hysteresis, the wall, the tiredness, what it is busy with. */
const RULES = pure.CLOSE_QUARTERS
const stuck: pure.CloseState = { close: true, seconds: 1, since: Infinity }
const input = (over: Partial<pure.CloseInput> = {}): pure.CloseInput => ({ state: stuck, distance: 0.45, room: Infinity, tiredness: 0, temperament: 'fighter', busy: false, roll: 0, ...over })
/** How many of 100 even rolls are a hop. */
const hops = (over: Partial<pure.CloseInput>): number => Array.from({ length: 100 }, (_, i) => pure.closeActionOf(input({ ...over, roll: (i + 0.5) / 100 }))).filter((action) => action.kind === 'hop').length

describe('closeStateAfter', () => {
  const after = (state: pure.CloseState, distance: number, dt = 0.1) => pure.closeStateAfter({ state, distance, dt })
  it('is close from `near`, and until past `clear`: a body that sways between the two neither begins nor ends it', () => {
    const between = (RULES.near + RULES.clear) / 2
    expect(after(pure.CLOSE_STATE_START, between).close).toBe(false)
    const close = after(pure.CLOSE_STATE_START, RULES.near)
    expect(close).toMatchObject({ close: true, seconds: 0 })
    const swayed = after(close, between)
    expect(swayed.close).toBe(true)
    expect(swayed.seconds).toBeCloseTo(0.1, 9)
    expect(after(swayed, RULES.clear + 0.01)).toMatchObject({ close: false, seconds: 0 })
  })
  it.each([30, 60, 144])('hops no more than once in the cooldown with the other always on it, at %i frames a second', (fps) => {
    let state = pure.CLOSE_STATE_START
    const at: number[] = []
    for (let i = 0; i < 10 * fps; i++) {
      state = after(state, 0.45, 1 / fps)
      if (pure.closeActionOf(input({ state })).kind === 'none') continue
      at.push(i / fps)
      state = pure.closeStateActed(state)
    }
    expect(at[0]).toBeGreaterThanOrEqual(RULES.dwell - 1e-6)
    expect(at.length).toBeGreaterThan(3)
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(RULES.cooldown - 1e-6)
  })
})

describe('closeActionOf', () => {
  it('hops as far as the two lack to be `apart`, and no farther than the body makes', () => {
    expect(pure.closeActionOf(input())).toEqual({ kind: 'hop', distance: RULES.apart - 0.45 })
    expect(pure.closeActionOf(input({ longest: 0.3 }))).toEqual({ kind: 'hop', distance: 0.3 })
    expect(pure.closeActionOf(input({ distance: 0 }))).toEqual({ kind: 'hop', distance: RULES.longest })
  })
  it('does nothing far off, just come near, just after it did, or in the middle of a blow, a defence or a fall', () => {
    expect(pure.closeActionOf(input({ state: { ...stuck, close: false } })).kind).toBe('none')
    expect(pure.closeActionOf(input({ state: { ...stuck, seconds: RULES.dwell / 2 } })).kind).toBe('none')
    expect(pure.closeActionOf(input({ state: { ...stuck, since: RULES.cooldown / 2 } })).kind).toBe('none')
    expect(pure.closeActionOf(input({ busy: true })).kind).toBe('none')
  })
  it('never hops with no floor behind it: a shorter hop while there is some, then a grab, or nothing with no grab to play', () => {
    const room = RULES.behind + 0.3
    const short = pure.closeActionOf(input({ room }))
    expect(short.kind).toBe('hop')
    if (short.kind === 'hop') expect(short.distance).toBeCloseTo(0.3, 9)
    for (const free of [0, 0.1, RULES.behind + RULES.shortest - 0.01]) {
      expect(hops({ room: free })).toBe(0)
      expect(pure.closeActionOf(input({ room: free })).kind).toBe('grab')
      expect(pure.closeActionOf(input({ room: free, canGrab: false })).kind).toBe('none')
    }
  })
  it('hops less the more tired it is, not at all once spent, and by its temperament', () => {
    expect(hops({})).toBe(65)
    expect(hops({ tiredness: 0.4 })).toBeLessThan(hops({}))
    expect(hops({ tiredness: RULES.spent })).toBe(0)
    expect(pure.closeActionOf(input({ tiredness: 1 })).kind).toBe('grab')
    expect(pure.closeActionOf(input({ tiredness: 1, canGrab: false })).kind).toBe('none')
    expect(hops({ temperament: 'defensive' })).toBeGreaterThan(hops({}))
    expect(hops({ temperament: 'untrained' })).toBeLessThan(hops({}))
    expect(hops({ canGrab: false })).toBe(100)
  })
  it('hops once in `hopEvery` with the other always on it, and grabs in between (nothing, with no grab to play)', () => {
    for (const canGrab of [true, false]) {
      let state = pure.CLOSE_STATE_START
      const hopped: number[] = []
      let grabbed = 0
      for (let i = 0; i < 60 * 60; i++) {
        state = pure.closeStateAfter({ state, distance: 0.5, dt: 1 / 60 })
        const { kind } = pure.closeActionOf(input({ state, distance: 0.5, canGrab }))
        if (kind === 'none') continue
        if (kind === 'hop') hopped.push(i / 60)
        else grabbed++
        state = pure.closeStateActed(state, kind)
      }
      expect(hopped.length).toBeGreaterThan(1)
      expect(hopped.length).toBeLessThanOrEqual(8)
      for (let i = 1; i < hopped.length; i++) expect(hopped[i]! - hopped[i - 1]!).toBeGreaterThanOrEqual(RULES.hopEvery - 1e-6)
      expect(grabbed > 0).toBe(canGrab)
    }
  })
  it('goes by the rules it is given', () => {
    expect(pure.closeActionOf(input(), { ...RULES, apart: 0.8 })).toEqual({ kind: 'hop', distance: 0.8 - 0.45 })
  })
})
