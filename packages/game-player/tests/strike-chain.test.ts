import { describe, expect, it } from 'vitest'

import { STRIKE_CHAIN_DEFAULTS, createStrikeChain, opensAtOf } from '../src/strike-chain'

// a blow: 0.5 s to its impact, 0.4 s back to the guard; its window opens at its impact (the default: the next punch leaves as the first lands)
const IMPACT = 0.5
const BACK = 0.4
const OPENS = IMPACT + BACK * (1 - STRIKE_CHAIN_DEFAULTS.window)
const STEPS = 4
const RESET = 1

/** Presses at `times` (seconds) on a fresh chain, the blows thrown as the room throws them (each press or kept press due, one frame at a time); answers the steps and their start times. */
const drive = (times: readonly number[], until = 6): { steps: number[]; at: number[] } => {
  const chain = createStrikeChain()
  const steps: number[] = []
  const at: number[] = []
  const throwNow = (now: number): void => {
    steps.push(chain.step(now, STEPS, RESET))
    at.push(now)
    chain.thrown(now, IMPACT, BACK)
  }
  const pending = [...times]
  for (let frame = 0; frame <= until * 60; frame++) {
    const now = frame / 60
    if (chain.due(now)) throwNow(now)
    while (pending.length > 0 && pending[0]! <= now + 1e-9) {
      pending.shift()
      if (chain.press(now) === 'now') throwNow(now)
    }
  }
  return { steps, at }
}

describe('the strike chain (a fighter pressing the punch)', () => {
  it('a press while a blow plays is kept and thrown at its contact, not lost nor at once; a narrower window opens later in the way back', () => {
    expect(OPENS).toBe(IMPACT)
    expect(opensAtOf(IMPACT, IMPACT + BACK, { window: 0.4 })).toBeCloseTo(IMPACT + 0.6 * BACK, 9)
    const narrow = createStrikeChain({ window: 0.4 })
    narrow.thrown(0, IMPACT, BACK)
    expect(narrow.opensAt).toBeCloseTo(IMPACT + 0.6 * BACK, 9)
    const chain = createStrikeChain()
    expect(chain.press(0)).toBe('now')
    chain.thrown(0, IMPACT, BACK)
    expect(chain.opensAt).toBeCloseTo(OPENS, 9)
    expect(chain.press(0.1)).toBe('kept')
    expect(chain.due(OPENS - 0.01)).toBe(false)
    expect(chain.due(OPENS)).toBe(true)
    expect(chain.due(OPENS)).toBe(false)
  })

  it('two and three presses in the window give two and three different steps, in the chain order', () => {
    const two = drive([0, 0.3])
    expect(two.steps).toEqual([0, 1])
    expect(two.at[1]).toBeCloseTo(OPENS, 1)
    // the third press comes during the second blow: kept for its window
    const three = drive([0, 0.3, 0.9])
    expect(three.steps).toEqual([0, 1, 2])
    expect(new Set(three.steps).size).toBe(3)
  })

  it('a press after the reset (past the window) starts the chain over', () => {
    const late = drive([0, IMPACT + BACK + RESET + 0.1])
    expect(late.steps).toEqual([0, 0])
    const inTime = drive([0, IMPACT + BACK + RESET - 0.1])
    expect(inTime.steps).toEqual([0, 1])
  })

  it('ten presses mashed during one blow throw the blow and one more: the first press counts, the rest are let go', () => {
    const chain = createStrikeChain()
    expect(chain.press(0)).toBe('now')
    chain.thrown(0, IMPACT, BACK)
    const answers = Array.from({ length: 9 }, (_, i) => chain.press(0.05 * (i + 1)))
    expect(answers.filter((answer) => answer === 'kept')).toHaveLength(1)
    expect(answers.filter((answer) => answer === 'dropped')).toHaveLength(8)
    const mashed = drive(Array.from({ length: 10 }, (_, i) => i * 0.04), 3)
    expect(mashed.steps).toEqual([0, 1])
  })

  it('a steady mash runs the whole chain round and never throws faster than each blow opens its window', () => {
    const mashed = drive(Array.from({ length: 100 }, (_, i) => i * 0.05), 5)
    expect(mashed.steps.slice(0, 5)).toEqual([0, 1, 2, 3, 0])
    for (let k = 1; k < mashed.at.length; k++) expect(mashed.at[k]! - mashed.at[k - 1]!).toBeGreaterThanOrEqual(OPENS - 1 / 60)
  })

  it('a blow over at its impact (no way back known) opens at its impact; clear lets the kept press go and starts over', () => {
    const chain = createStrikeChain()
    chain.press(0)
    chain.step(0, STEPS, RESET)
    chain.thrown(0, 0.2, 0)
    expect(chain.opensAt).toBeCloseTo(0.2, 9)
    expect(chain.press(0.1)).toBe('kept')
    chain.clear()
    expect(chain.kept).toBe(0)
    expect(chain.due(0.3)).toBe(false)
    expect(chain.step(0.3, STEPS, RESET)).toBe(0)
  })

  it('a kept press its tool could not throw yet (its own rate) is put back and given again, never more than `keep`', () => {
    const chain = createStrikeChain()
    chain.press(0)
    chain.thrown(0, IMPACT, BACK)
    expect(chain.press(0.1)).toBe('kept')
    expect(chain.due(IMPACT)).toBe(true)
    chain.putBack()
    chain.putBack()
    expect(chain.kept).toBe(1)
    expect(chain.due(IMPACT + 1 / 60)).toBe(true)
    expect(chain.due(IMPACT + 2 / 60)).toBe(false)
  })
})
